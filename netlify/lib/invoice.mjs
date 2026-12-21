import {randomUUID,createHmac,timingSafeEqual} from 'node:crypto';
import pricing from '../../products/pricing.js';

export const CHUNK_BYTES=3*1024*1024, MAX_IMAGE=20_000_000, ATTACHMENT_BUDGET=16_000_000;
const UPLOAD_TTL=60*60*1000, RETENTION=7*24*60*60*1000;
const types=new Set(['image/png','image/jpeg','image/webp']);
const limitEmail=/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const safeName=/^[a-zA-Z0-9._-]{1,120}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const dollars=n=>'$'+(n/100).toFixed(2);
const keyManifest=id=>'manifest/'+id;
const keyChunk=(id,i,k)=>'chunks/'+id+'/'+i+'/'+k;
const chunks=f=>Math.ceil(f.size/CHUNK_BYTES);
const partSize=(f,k)=>Math.min(CHUNK_BYTES,f.size-k*CHUNK_BYTES);
class InvoiceError extends Error{constructor(status,message){super(message);this.status=status;}}
const check=(v,status,msg)=>{if(!v)throw new InvoiceError(status,msg);};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export const respond=fn=>async(req,context)=>{try{return await fn(req,context);}catch(e){if(e instanceof InvoiceError)return json({error:e.message},e.status);console.error('Apparel invoice service failed',e?.name||'Error');return json({error:'Invoice service is temporarily unavailable. Your design is still on this page; please retry.'},503);}};
const int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const clean=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(s);
const validEmail=s=>clean(s,254)&&limitEmail.test(s);
function validMagic(type,b){
  if(type==='image/png')return b.length>=8&&Buffer.from(b.subarray(0,8)).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if(type==='image/jpeg')return b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255;
  return b.length>=12&&Buffer.from(b.subarray(0,4)).toString()==='RIFF'&&Buffer.from(b.subarray(8,12)).toString()==='WEBP';
}
function manifest(input){
  check(input&&typeof input==='object',400,'Invalid request.');
  check(!input.website,400,'Invalid request.');
  check(clean(input.name,100)&&validEmail(input.email),400,'Enter a valid name and email address.');
  let quote;try{quote=pricing.quote(input.config);}catch{throw new InvoiceError(400,'Invalid product configuration. Review your design and retry.');}
  const config=input.config;
  check(Array.isArray(config.front)&&Array.isArray(config.back),400,'Invalid artwork layers.');
  const files=input.files;
  check(Array.isArray(files)&&files.length>=2&&files.length<=14,400,'Invalid file count.');
  check(files.every(f=>f&&typeof f.name==='string'&&safeName.test(f.name)&&types.has(f.type)&&int(f.size,1,MAX_IMAGE)&&['original','mockup'].includes(f.kind)),400,'Invalid image or file size.');
  check(new Set(files.map(f=>f.name)).size===files.length,400,'Files must have unique attachment names.');
  const mockups=files.filter(f=>f.kind==='mockup');
  check(mockups.length===2&&['front-mockup.jpg','back-mockup.jpg'].every(n=>mockups.some(f=>f.name===n&&f.type==='image/jpeg'&&f.size<=1_000_000)),400,'Missing garment mockups.');
  const originals=files.filter(f=>f.kind==='original');
  const mapping=input.mapping;
  check(mapping&&['front','back'].every(side=>Array.isArray(mapping[side])&&mapping[side].length===config[side].length&&mapping[side].every(m=>m&&clean(m.source,180)&&(m.file===null?m.source==='Blackbeard sample design':originals.some(f=>f.name===m.file)))),400,'Invalid artwork attachment mapping.');
  check(originals.every(f=>['front','back'].some(side=>mapping[side].some(m=>m.file===f.name))),400,'Unreferenced artwork attachment.');
  // Keep exactly the fields necessary to reproduce the design, not arbitrary client data.
  const reduced={product:config.product,size:config.size,color:config.color,quantity:config.quantity};
  for(const side of ['front','back']){
    reduced[side]=config[side].map(a=>{
      check(int(a.x,-100,100)&&int(a.y,-100,100)&&typeof a.removeBackground==='boolean'&&int(a.tolerance,8,100)&&int(a.stagger,0,100)&&a.crop&&['left','right','top','bottom'].every(e=>int(a.crop[e],0,90))&&a.crop.left+a.crop.right<=90&&a.crop.top+a.crop.bottom<=90,400,'Invalid artwork adjustment.');
      return {placement:a.placement,pattern:a.pattern,scale:a.scale,x:a.x,y:a.y,width:a.width,height:a.height,cols:a.cols,rows:a.rows,stagger:a.stagger,removeBackground:a.removeBackground,tolerance:a.tolerance,crop:{left:a.crop.left,right:a.crop.right,top:a.crop.top,bottom:a.crop.bottom}};
    });
  }
  return {name:input.name.trim(),email:input.email.trim(),config:reduced,quote,files:files.map(f=>({name:f.name,type:f.type,size:f.size,kind:f.kind})),mapping:{front:mapping.front.map(m=>({source:m.source,file:m.file})),back:mapping.back.map(m=>({source:m.source,file:m.file}))}};
}
function emailText(m,links){
  const {config:c,quote:q}=m;
  const lines=['BLACKBEARD GRAPHICS — APPAREL INVOICE REQUEST','Request reference: '+m.id,'Customer: '+m.name,'Reply email: '+m.email,'Product: '+pricing.products[c.product].label,'Color / Size: '+c.color+' / '+c.size,'Quantity: '+c.quantity,'Base garment: '+dollars(q.base),'Front print: '+dollars(q.front),'Back print: '+dollars(q.back),'Per garment: '+dollars(q.unit),'Estimated merchandise subtotal: '+dollars(q.total),'Tax and shipping not included. No payment has been taken.'];
  for(const side of ['front','back']){
    lines.push('',side.toUpperCase()+' ARTWORK:');
    c[side].forEach((a,i)=>{const f=m.mapping[side][i];lines.push((i+1)+'. '+f.source+' | '+(f.file||'Blackbeard sample')+' | '+a.pattern+' | '+a.placement+' | scale '+a.scale+'% | x '+a.x+'%, y '+a.y+'% | crop '+JSON.stringify(a.crop)+' | background removal '+(a.removeBackground?'on ('+a.tolerance+')':'off')+(a.pattern==='grid'?' | '+a.cols+' columns × '+a.rows+' rows, stagger '+a.stagger+'%':''));});
    if(!c[side].length)lines.push('No artwork.');
  }
  lines.push('', 'Original artwork and both mockups are attached when within the email attachment budget.');
  if(links.length)lines.push('Additional full-resolution originals (private links expire in 7 days):',...links.map(l=>l.name+' — '+l.url));
  return lines.join('\n');
}

export function createInvoiceService({store,env=process.env,fetcher=fetch,now=Date.now}){
  function settings(context){
    check(context?.deploy?.context==='production'||env.INVOICE_ENABLE_PREVIEW==='true',503,'Automatic invoice delivery is not enabled in this preview.');
    check(env.RESEND_API_KEY&&env.INVOICE_FROM_EMAIL&&validEmail(env.INVOICE_TO_EMAIL||'')&&typeof env.INVOICE_TOKEN_SECRET==='string'&&env.INVOICE_TOKEN_SECRET.length>=32,503,'Invoice email is not configured yet. Please contact Blackbeard Graphics.');
    return {key:env.RESEND_API_KEY,from:env.INVOICE_FROM_EMAIL,to:env.INVOICE_TO_EMAIL,secret:env.INVOICE_TOKEN_SECRET};
  }
  function sign(value,secret){return createHmac('sha256',secret).update(value).digest('base64url');}
  function token(kind,id,expiry,index,secret){const value=[kind,id,expiry,index].join(':');return Buffer.from(value).toString('base64url')+'.'+sign(value,secret);}
  function verify(raw,kind,secret){
    check(typeof raw==='string'&&raw.length<350,401,'Missing or invalid upload session.');
    const [payload,sig,extra]=raw.split('.');
    check(payload&&sig&&!extra,401,'Invalid session.');
    let value;try{value=Buffer.from(payload,'base64url').toString('utf8');}catch{throw new InvoiceError(401,'Invalid session.');}
    const correct=Buffer.from(sign(value,secret)),given=Buffer.from(sig);
    check(given.length===correct.length&&timingSafeEqual(given,correct),401,'Invalid session.');
    const [scope,id,expiry,index,other]=value.split(':');
    check(scope===kind&&!other&&uuid.test(id)&&Number.isSafeInteger(Number(expiry))&&Number(expiry)>now(),401,'This session or download link has expired.');
    return {id,expiry:Number(expiry),index:Number(index)};
  }
  function post(req){
    check(req.method==='POST',405,'Method not allowed.');
    const origin=req.headers.get('origin');
    check(!origin||origin===new URL(req.url).origin,403,'Cross-site requests are not allowed.');
  }
  async function session(req,secret){
    const raw=req.headers.get('authorization')?.replace(/^Bearer /,'');
    const t=verify(raw,'upload',secret);
    const m=await store.get(keyManifest(t.id),{type:'json'});
    check(m&&m.id===t.id,404,'Upload session not found.');
    return m;
  }
  async function start(req,context){
    post(req);const cfg=settings(context);
    const raw=await req.text();check(raw.length<=65_000,413,'Invoice request is too large.');
    let data;try{data=JSON.parse(raw);}catch{throw new InvoiceError(400,'Invalid request.');}
    const details=manifest(data),id=randomUUID(),created=now(),expires=created+RETENTION;
    await store.setJSON(keyManifest(id),{...details,id,created,expires,status:'open'});
    return json({id,token:token('upload',id,created+UPLOAD_TTL,-1,cfg.secret),chunkBytes:CHUNK_BYTES});
  }
  async function upload(req,context){
    post(req);const cfg=settings(context),m=await session(req,cfg.secret);
    check(m.status==='open',409,'This request has already been submitted.');
    const q=new URL(req.url).searchParams,i=Number(q.get('file')),k=Number(q.get('part'));
    check(q.has('file')&&q.has('part')&&int(i,0,m.files.length-1),400,'Invalid file index.');
    const f=m.files[i];
    check(int(k,0,chunks(f)-1),400,'Invalid file part.');
    const bytes=new Uint8Array(await req.arrayBuffer());
    check(bytes.length===partSize(f,k),400,'Incomplete file part.');
    check(k!==0||validMagic(f.type,bytes),400,'The selected file is not a valid PNG, JPEG or WebP image.');
    await store.set(keyChunk(m.id,i,k),bytes.buffer,{metadata:{size:bytes.length},onlyIfNew:true});
    return json({ok:true});
  }
  async function allParts(m){
    for(let i=0;i<m.files.length;i++){
      const f=m.files[i],parts=await Promise.all(Array.from({length:chunks(f)},(_,k)=>store.getMetadata(keyChunk(m.id,i,k))));
      check(parts.every((p,k)=>p?.metadata?.size===partSize(f,k)),409,'One or more image uploads are incomplete. Please retry.');
    }
  }
  async function loadFile(m,i){
    const f=m.files[i],parts=await Promise.all(Array.from({length:chunks(f)},(_,k)=>store.get(keyChunk(m.id,i,k),{type:'arrayBuffer'})));
    check(parts.every((p,k)=>p&&p.byteLength===partSize(f,k)),409,'One or more image uploads are incomplete. Please retry.');
    return Buffer.concat(parts.map(p=>Buffer.from(p)),f.size);
  }
  async function deleteParts(m,i){const f=m.files[i];await Promise.all(Array.from({length:chunks(f)},(_,k)=>store.delete(keyChunk(m.id,i,k))));}
  async function send(req,context){
    post(req);const cfg=settings(context),m=await session(req,cfg.secret);
    if(m.status==='sent')return json({ok:true,id:m.id,attached:m.attached,linked:m.linked});
    await allParts(m);
    let budget=ATTACHMENT_BUDGET;const attachments=[],links=[],attachedIndex=[],linkedIndex=[];
    // Always attach both mockups, then attach full-resolution originals as the inbox-safe budget permits.
    const order=m.files.map((f,i)=>({f,i})).sort((a,b)=>Number(b.f.kind==='mockup')-Number(a.f.kind==='mockup'));
    const origin=(env.INVOICE_DOWNLOAD_ORIGIN||new URL(req.url).origin).replace(/\/$/,'');
    for(const {f,i} of order){
      if(f.size<=budget){
        const bytes=await loadFile(m,i);
        attachments.push({filename:f.name,content:bytes.toString('base64')});budget-=f.size;attachedIndex.push(i);
      }else{
        linkedIndex.push(i);
        links.push({name:f.name,url:origin+'/api/apparel/invoice/download?token='+encodeURIComponent(token('download',m.id,m.expires,i,cfg.secret))});
      }
    }
    const metadata=Buffer.from(JSON.stringify({requestId:m.id,config:m.config,artworkFiles:m.mapping,quote:m.quote},null,2));
    attachments.push({filename:'design-settings.json',content:metadata.toString('base64')});
    const response=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+cfg.key,'Content-Type':'application/json','Idempotency-Key':'apparel-invoice/'+m.id},body:JSON.stringify({from:cfg.from,to:[cfg.to],reply_to:m.email,subject:'Blackbeard Graphics invoice request — '+pricing.products[m.config.product].label+' — '+m.id.slice(0,8),text:emailText(m,links),attachments})});
    if(!response.ok){console.error('Invoice email provider returned status',response.status);throw new InvoiceError(503,'Email delivery is temporarily unavailable. No payment was taken. Please retry.');}
    const result=await response.json();
    check(typeof result.id==='string'&&result.id.length>0,503,'Email delivery could not be confirmed. Please retry.');
    await store.setJSON(keyManifest(m.id),{...m,status:'sent',sentAt:now(),providerId:result.id,attached:attachedIndex.length,linked:linkedIndex.length,linkedIndex});
    // Attached originals don't need to remain in staging storage.
    await Promise.allSettled(attachedIndex.map(i=>deleteParts(m,i)));
    return json({ok:true,id:m.id,attached:attachedIndex.length,linked:linkedIndex.length});
  }
  async function download(req,context){
    check(req.method==='GET',405,'Method not allowed.');const cfg=settings(context);
    const t=verify(new URL(req.url).searchParams.get('token'),'download',cfg.secret),m=await store.get(keyManifest(t.id),{type:'json'});
    check(m&&m.status==='sent'&&m.expires>now()&&int(t.index,0,m.files.length-1)&&m.linkedIndex.includes(t.index),404,'This download is no longer available.');
    const f=m.files[t.index];let k=0;
    const stream=new ReadableStream({async pull(controller){if(k>=chunks(f)){controller.close();return;}try{const part=await store.get(keyChunk(m.id,t.index,k),{type:'arrayBuffer'});if(!part||part.byteLength!==partSize(f,k))throw Error('Missing file part');controller.enqueue(new Uint8Array(part));k++;}catch(e){controller.error(e);}}});
    return new Response(stream,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+f.name+'"','Content-Length':String(f.size),'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
  }
  async function cleanup(){
    const {blobs}=await store.list({prefix:'manifest/'});
    for(const b of blobs){
      const m=await store.get(b.key,{type:'json'});
      if(!m||!uuid.test(m.id))continue;
      if((m.status==='open'&&now()>m.created+UPLOAD_TTL)||(m.status==='sent'&&now()>m.expires)){
        await Promise.all(m.files.map((_,i)=>deleteParts(m,i)));
        await store.delete(b.key);
      }
    }
    return json({ok:true});
  }
  return {start:respond(start),upload:respond(upload),send:respond(send),download:respond(download),cleanup:respond(cleanup)};
}
