const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const mail=require('../products/gmail-invoice.js');
const code=fs.readFileSync(require.resolve('../tools/google-mail/Code.gs'),'utf8');
const png=Uint8Array.from([137,80,78,71,13,10,26,10,1,2,3,4]);
const jpg=Uint8Array.from([255,216,255,1,2,3,255,217]);
const webp=Uint8Array.from([82,73,70,70,0,0,0,0,87,69,66,80,1,2,3]);
const files=[{blob:new Blob([png],{type:'image/png'}),name:'front-1-image.png',kind:'original'},{blob:new Blob([webp],{type:'image/webp'}),name:'back-1-image.webp',kind:'original'},...['front','back'].map(side=>({blob:new Blob([jpg],{type:'image/jpeg'}),name:side+'-mockup.jpg',kind:'mockup'}))];
const order={name:'Test Customer',email:'customer@example.com',honey:'',product:'Custom hoodie',reference:'test-order-000001',quote:'Price: $49.00',settings:{config:{product:'hoodie',size:'L'},artworkFiles:{front:[{file:'front-1-image.png'}],back:[{file:'back-1-image.webp'}]}},files};
const endpoint='https://script.google.com/macros/s/test-identifier/exec';
function runtime({throwMail=false,quota=100}={}){
 const sent=[],props={};
 const env={ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})},Utilities:{base64Decode:s=>Array.from(Buffer.from(s,'base64')),newBlob:(bytes,type,name)=>({bytes:Buffer.from(bytes),type,name})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]||null,setProperty:(k,v)=>{props[k]=v}})},MailApp:{getRemainingDailyQuota:()=>quota,sendEmail:m=>{if(throwMail)throw Error('internal mail failure');sent.push(m)}}};
 vm.createContext(env);vm.runInContext(code,env);
 return {sent,env,post:p=>env.doPost({postData:{contents:JSON.stringify(p)}})};
}
test('Google send receives byte-identical originals and both garment mockups, with only the owner as recipient',async()=>{
 const rt=runtime();let request;
 const result=await mail.send(order,{endpoint,fetcher:async(url,opts)=>{
   assert.equal(url,endpoint);assert.equal(opts.method,'POST');assert.equal(opts.headers['Content-Type'],'text/plain;charset=UTF-8');assert.equal(opts.credentials,'omit');
   request=JSON.parse(opts.body);request.to='attacker@example.com';request.cc='attacker@example.com';
   return {ok:true,json:async()=>rt.post(request)};
 }});
 assert.equal(result.attachments,4);assert.equal(rt.sent.length,1);const m=rt.sent[0];assert.equal(m.to,'mrericsouza@gmail.com');assert.equal(m.cc,undefined);assert.equal(m.bcc,undefined);assert.equal(m.replyTo,order.email);assert.match(m.body,/Price: \$49\.00/);
 for(let i=0;i<files.length;i++){assert.equal(m.attachments[i].name,files[i].name);assert.equal(m.attachments[i].type,files[i].blob.type);assert.deepEqual(m.attachments[i].bytes,Buffer.from(await files[i].blob.arrayBuffer()))}
 assert.equal(rt.post(request).ok,true);assert.equal(rt.sent.length,1);
});
test('no provider configured, no submission attempted',async()=>{await assert.rejects(mail.send(order,{endpoint:'',fetcher:()=>{assert.fail('attempted send')}}),/not configured/)});
test('invalid or failed receipt is not a success',async()=>{
 await assert.rejects(mail.send(order,{endpoint,fetcher:async()=>({ok:false})}),/could not be confirmed/);
 await assert.rejects(mail.send(order,{endpoint,fetcher:async()=>({ok:true,json:async()=>({ok:true,reference:order.reference,attachments:1})})}),/not confirmed/);
 await assert.rejects(mail.send(order,{endpoint,fetcher:async()=>({ok:true,json:async()=>({ok:false,message:'Quota reached'})})}),/Quota reached/);
});
test('attachment limits and both mockups are mandatory in client and server',async()=>{
 await assert.rejects(mail.buildPayload({...order,files:files.slice(0,3)}),/Both garment mockups/);
 const large={blob:new Blob([new Uint8Array(mail.MAX_BYTES)],{type:'image/png'}),name:'front-1-large.png',kind:'original'};
 await assert.rejects(mail.buildPayload({...order,files:[large,...files.slice(2)]}),/10 MB/);
 const p=await mail.buildPayload(order),rt=runtime();
 assert.equal(rt.post({...p,attachments:p.attachments.slice(0,3)}).ok,false);
 const wrong={...p.attachments[0],base64:Buffer.alloc(p.attachments[0].bytes).toString('base64')};
 assert.equal(rt.post({...p,attachments:[wrong,...p.attachments.slice(1)]}).ok,false);
 assert.equal(rt.sent.length,0);
});
test('quota and uncertain mail outcomes never claim delivery or send duplicate messages',async()=>{
 const p=await mail.buildPayload(order);
 const rt=runtime({quota:0});assert.equal(rt.post(p).ok,false);assert.equal(rt.sent.length,0);
 const fail=runtime({throwMail:true});assert.equal(fail.post(p).ok,false);assert.match(fail.post(p).message,/earlier attempt/);
 const success=runtime();for(let n=0;n<10;n++)assert.equal(success.post({...p,reference:'rate-order-'+String(n).padStart(4,'0')}).ok,true);
 assert.equal(success.post({...p,reference:'rate-order-9999'}).ok,false);assert.equal(success.sent.length,10);
});
test('rejects invalid honeypot, address, file suffix, and unsupported garment',async()=>{
 const p=await mail.buildPayload(order),rt=runtime();for(const update of [{honey:'bot'},{email:'bad\r\ncc@example.com'},{product:'not a garment'},{attachments:[{...p.attachments[0],name:'front-1-image.exe'},...p.attachments.slice(1)]}])assert.equal(rt.post({...p,...update}).ok,false);
 assert.equal(rt.sent.length,0);
});
