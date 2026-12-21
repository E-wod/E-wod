import test from 'node:test';
import assert from 'node:assert/strict';
import {createInvoiceService,CHUNK_BYTES,MAX_IMAGE} from '../netlify/lib/invoice.mjs';

class FakeStore{
  map=new Map();
  async setJSON(key,value){this.map.set(key,{data:structuredClone(value),metadata:{}});}
  async get(key,{type}={}){const item=this.map.get(key);if(!item)return null;return type==='json'?structuredClone(item.data):item.data.slice(0);}
  async set(key,value,{metadata,onlyIfNew}={}){if(onlyIfNew&&this.map.has(key))return {modified:false};this.map.set(key,{data:value.slice(0),metadata});return {modified:true};}
  async getMetadata(key){return this.map.get(key)?{metadata:this.map.get(key).metadata}:null;}
  async delete(key){this.map.delete(key);}
  async list({prefix}){return {blobs:[...this.map.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))};}
}
const env={RESEND_API_KEY:'test-only',INVOICE_FROM_EMAIL:'Test <invoice@example.com>',INVOICE_TO_EMAIL:'owner@example.com',INVOICE_TOKEN_SECRET:'a'.repeat(64),INVOICE_DOWNLOAD_ORIGIN:'https://example.com'};
const ctx={deploy:{context:'production'}};
const png=size=>{const b=Buffer.alloc(size,43);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);return b;};
const jpeg=Buffer.from([255,216,255,224,0,1,2,3,255,217]);
const jpegFile=side=>({name:side+'-mockup.jpg',type:'image/jpeg',kind:'mockup',size:jpeg.length,bytes:jpeg});
const original=(name,bytes)=>({name,type:'image/png',kind:'original',size:bytes.length,bytes});
const art={placement:'center',pattern:'single',scale:75,x:0,y:0,width:250,height:150,cols:6,rows:10,stagger:50,removeBackground:false,tolerance:34,crop:{left:0,right:0,top:0,bottom:0}};
const dataFor=(files)=>({name:'Test Customer',email:'test@example.com',website:'',config:{product:'hoodie',size:'L',color:'black',quantity:2,front:[art],back:[]},files:files.map(({bytes,...f})=>f),mapping:{front:[{source:'test.png',file:files[2].name}],back:[]}});
const request=(path,init={})=>new Request('https://example.com/api/apparel/invoice/'+path,{...init,headers:{origin:'https://example.com',...init.headers}});
const start=(svc,data,context=ctx)=>svc.start(request('start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),context);
const send=(svc,session)=>svc.send(request('send',{method:'POST',headers:{authorization:'Bearer '+session.token}}),ctx);
async function upload(svc,session,files){
  for(let i=0;i<files.length;i++)for(let p=0;p<Math.ceil(files[i].size/CHUNK_BYTES);p++){
    const bytes=files[i].bytes.subarray(p*CHUNK_BYTES,(p+1)*CHUNK_BYTES);
    const res=await svc.upload(request('upload?file='+i+'&part='+p,{method:'POST',headers:{authorization:'Bearer '+session.token,'Content-Type':'application/octet-stream'},body:bytes}),ctx);
    assert.equal(res.status,200,await res.text());
  }
}
const make=(opts={})=>{const store=new FakeStore();const emails=[];const fetcher=async(url,init)=>{assert.equal(url,'https://api.resend.com/emails');emails.push({headers:init.headers,body:JSON.parse(init.body)});return new Response(JSON.stringify({id:'mock-email'}),{status:200,headers:{'Content-Type':'application/json'}});};return {store,emails,svc:createInvoiceService({store,env,fetcher,...opts})};};

test('original upload and both mockups are actual email attachments; amount is recomputed, reply-to fixed to customer',async()=>{
 const {svc,emails,store}=make();
 const files=[jpegFile('front'),jpegFile('back'),original('front-1-test.png',png(1024))];
 const payload=dataFor(files);payload.quote={total:1};
 const r=await start(svc,payload);assert.equal(r.status,200);const session=await r.json();
 assert.equal((await send(svc,session)).status,409);
 await upload(svc,session,files);
 const sent=await send(svc,session);assert.equal(sent.status,200,await sent.clone().text());const result=await sent.json();
 assert.equal(result.attached,3);assert.equal(result.linked,0);assert.equal(emails.length,1);
 const email=emails[0].body;assert.deepEqual(email.to,['owner@example.com']);assert.equal(email.reply_to,'test@example.com');
 assert.match(email.text,/Estimated merchandise subtotal: \$(?!0\.01)/);
 assert.deepEqual(email.attachments.map(f=>f.filename),['front-mockup.jpg','back-mockup.jpg','front-1-test.png','design-settings.json']);
 assert.deepEqual(Buffer.from(email.attachments[2].content,'base64'),files[2].bytes);
 assert.equal((await send(svc,session)).status,200);assert.equal(emails.length,1);
 assert(![...store.map.keys()].some(k=>k.startsWith('chunks/')));
});

test('large original is preserved in private storage and delivered using an expiring signed link',async()=>{
 let time=Date.now();const {svc,emails,store}=make({now:()=>time});
 const bytes=png(MAX_IMAGE);const files=[jpegFile('front'),jpegFile('back'),original('front-1-large.png',bytes)];
 const response=await start(svc,dataFor(files));assert.equal(response.status,200);const session=await response.json();await upload(svc,session,files);
 const sent=await send(svc,session);assert.equal(sent.status,200);assert.equal((await sent.json()).linked,1);assert.equal(emails[0].body.attachments.length,3);
 const url=emails[0].body.text.match(/https:\/\/example\.com\/api\/apparel\/invoice\/download\?token=[^ \n]+/)[0];
 const link=await svc.download(new Request(url),ctx);assert.equal(link.status,200);assert.deepEqual(Buffer.from(await link.arrayBuffer()),bytes);
 const tampered=new URL(url);tampered.searchParams.set('token',tampered.searchParams.get('token')+'x');assert.equal((await svc.download(new Request(tampered),ctx)).status,401);
 time+=8*24*60*60*1000;assert.equal((await svc.download(new Request(url),ctx)).status,401);
 assert.equal((await svc.cleanup(new Request('https://example.com/'),ctx)).status,200);assert.equal(store.map.size,0);
});

test('unconfigured previews, malformed orders, bad token, invalid MIME bytes and oversized files fail',async()=>{
 const {svc,emails,store}=make();
 const files=[jpegFile('front'),jpegFile('back'),original('front-1-test.png',png(20))];const data=dataFor(files);
 assert.equal((await start(svc,data,{deploy:{context:'deploy-preview'}})).status,503);assert.equal(store.map.size,0);
 const missing=make({env:{}});assert.equal((await start(missing.svc,data)).status,503);
 for(const bad of [{...data,website:'spam'},{...data,email:'bad'},{...data,config:{...data.config,size:'BAD'}},{...data,files:[...data.files.slice(0,2),{...data.files[2],size:MAX_IMAGE+1}]},{...data,files:[...data.files.slice(0,2),{...data.files[2],name:'../hack.png'}]}])assert.equal((await start(svc,bad)).status,400);
 const r=await start(svc,data);assert.equal(r.status,200);const session=await r.json();
 assert.equal((await send(svc,{token:session.token+'x'})).status,401);
 const bad=await svc.upload(request('upload?file=2&part=0',{method:'POST',headers:{authorization:'Bearer '+session.token},body:Buffer.alloc(20)}),ctx);assert.equal(bad.status,400);
 assert.equal(emails.length,0);
});

test('failed mail delivery keeps staging intact for a retry',async()=>{
 let attempts=0;
 const {svc,store}=make({fetcher:async()=>{attempts++;return attempts===1?new Response('{}',{status:503}):new Response('{"id":"mock-email"}',{status:200});}});
 const files=[jpegFile('front'),jpegFile('back'),original('front-1-test.png',png(1024))];
 const r=await start(svc,dataFor(files));const session=await r.json();await upload(svc,session,files);
 assert.equal((await send(svc,session)).status,503);
 assert([...store.map.keys()].some(k=>k.startsWith('chunks/')));
 assert.equal((await send(svc,session)).status,200);
 assert(![...store.map.keys()].some(k=>k.startsWith('chunks/')));
});
