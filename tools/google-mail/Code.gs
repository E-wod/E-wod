/**
 * Blackbeard Graphics invoice mailer — Google Apps Script (V8).
 * Deploy as the owner, access Anyone. Only MailApp send permission is required.
 * No recipient, subject, CC or BCC is accepted from the public request.
 */
const BB_RECIPIENT='mrericsouza@gmail.com';
const BB_MAX_BYTES=10_000_000;
const BB_MAX_BODY=13_600_000;
const BB_LIMIT_HOUR=10;
const BB_LIMIT_DAY=40;
const BB_TYPES=['image/png','image/jpeg','image/webp'];
const BB_PRODUCTS=['Custom T-shirt','Custom hoodie','Custom boxer briefs'];
const BB_STATE_KEY='blackbeard-mail-state-v1';
function doGet(){
  return bbJson_({ok:true,service:'Blackbeard apparel invoice mailer',version:1});
}
function doPost(e){
  let reference='';
  try{
    const raw=e&&e.postData&&e.postData.contents;
    if(typeof raw!=='string'||raw.length>BB_MAX_BODY)throw new Error('Request is missing or too large.');
    let payload;try{payload=JSON.parse(raw)}catch{throw new Error('Invalid request.')};
    const order=bbValidate_(payload);
    reference=order.reference;
    try{return bbJson_(bbDeliver_(order));}catch{return bbJson_({ok:false,reference,message:'The mail service is temporarily unavailable. Please contact Blackbeard with your reference.'});}
  }catch(error){
    // Never log or echo artwork, personal details, or an internal stack trace.
    return bbJson_({ok:false,reference,message:error instanceof Error?error.message:'Unable to process the request.'});
  }
}
function bbJson_(value){return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);}
function bbText_(value,max,label){
  if(typeof value!=='string'||!value.trim()||value.length>max)throw new Error('Invalid '+label+'.');
  return value.trim();
}
function bbImageMatches_(bytes,type){
  const b=i=>bytes[i]&255;
  if(type==='image/png')return bytes.length>=8&&[137,80,78,71,13,10,26,10].every((x,i)=>b(i)===x);
  if(type==='image/jpeg')return bytes.length>=3&&b(0)===255&&b(1)===216&&b(2)===255;
  if(type==='image/webp')return bytes.length>=12&&[82,73,70,70].every((x,i)=>b(i)===x)&&[87,69,66,80].every((x,i)=>b(i+8)===x);
  return false;
}
function bbValidate_(p){
  if(!p||p.version!==1||p.honey)throw new Error('Invalid invoice request.');
  const reference=bbText_(p.reference,80,'reference');
  if(!/^[A-Za-z0-9-]{12,80}$/.test(reference))throw new Error('Invalid request reference.');
  const name=bbText_(p.name,100,'customer name');
  const email=bbText_(p.email,254,'customer email');
  if(/[\r\n]/.test(name)||!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email))throw new Error('Invalid contact information.');
  if(!BB_PRODUCTS.includes(p.product))throw new Error('Invalid garment.');
  const quote=bbText_(p.quote,30_000,'quote');
  if(!p.settings||typeof p.settings!=='object'||Array.isArray(p.settings))throw new Error('Design configuration is missing.');
  const settings=JSON.stringify(p.settings,null,2);
  if(settings.length>60_000)throw new Error('Design configuration is too large.');
  if(!Array.isArray(p.attachments)||p.attachments.length<2||p.attachments.length>14)throw new Error('Both garment mockups are required.');
  const names=new Set(),mockups=new Set(),blobs=[];
  let total=0;
  for(const f of p.attachments){
    if(!f||!['original','mockup'].includes(f.kind)||!BB_TYPES.includes(f.type)||!Number.isInteger(f.bytes)||f.bytes<1||f.bytes>BB_MAX_BYTES||typeof f.name!=='string'||! /^[a-zA-Z0-9._-]{1,130}$/.test(f.name)||names.has(f.name))throw new Error('Invalid image attachment.');
    names.add(f.name);total+=f.bytes;
    if(total>BB_MAX_BYTES)throw new Error('Combined image attachments exceed 10 MB.');
    const requiredSuffix=f.type==='image/png'?/\.png$/i:f.type==='image/jpeg'?/\.jpe?g$/i:/\.webp$/i;
    if(!requiredSuffix.test(f.name))throw new Error('Image filename does not match its type.');
    if(f.kind==='mockup'){
      if(f.type!=='image/jpeg'||!['front-mockup.jpg','back-mockup.jpg'].includes(f.name))throw new Error('Invalid garment mockup.');
      mockups.add(f.name);
    }else if(!/^(front|back)-[1-6]-/.test(f.name))throw new Error('Invalid original artwork filename.');
    if(typeof f.base64!=='string'||f.base64.length!==4*Math.ceil(f.bytes/3)||!/^[A-Za-z0-9+/]*={0,2}$/.test(f.base64))throw new Error('Incomplete image data.');
    let bytes;try{bytes=Utilities.base64Decode(f.base64)}catch{throw new Error('Invalid image data.')}
    if(bytes.length!==f.bytes||!bbImageMatches_(bytes,f.type))throw new Error('Image data did not match the file type.');
    blobs.push(Utilities.newBlob(bytes,f.type,f.name));
  }
  if(mockups.size!==2)throw new Error('Both garment mockups are required.');
  return {reference,name,email,product:p.product,quote,settings,blobs};
}
function bbDeliver_(order){
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(10_000))return {ok:false,reference:order.reference,message:'The mail service is busy. Please retry.'};
  try{
    const prop=PropertiesService.getScriptProperties(),now=Date.now();
    let history;try{history=JSON.parse(prop.getProperty(BB_STATE_KEY)||'[]')}catch{history=[]}
    if(!Array.isArray(history))history=[];
    history=history.filter(x=>x&&typeof x.time==='number'&&now-x.time<86_400_000);
    const previous=history.find(x=>x.reference===order.reference);
    if(previous){
      if(previous.sent)return {ok:true,reference:order.reference,attachments:previous.attachments};
      return {ok:false,reference:order.reference,message:'The earlier attempt could not be confirmed. Contact Blackbeard with your reference instead of resubmitting.'};
    }
    if(history.length>=BB_LIMIT_DAY||history.filter(x=>now-x.time<3_600_000).length>=BB_LIMIT_HOUR||MailApp.getRemainingDailyQuota()<1)return {ok:false,reference:order.reference,message:'The mail service has reached its temporary capacity. Please try later.'};
    const entry={reference:order.reference,time:now,attachments:order.blobs.length,sent:false};
    history.push(entry);
    prop.setProperty(BB_STATE_KEY,JSON.stringify(history));
    try{
      MailApp.sendEmail({to:BB_RECIPIENT,replyTo:order.email,name:'Blackbeard Graphics',subject:'Blackbeard Graphics apparel invoice request — '+order.product,body:order.quote+'\n\nReference: '+order.reference+'\n\nDesign settings:\n'+order.settings,attachments:order.blobs});
      entry.sent=true;
      prop.setProperty(BB_STATE_KEY,JSON.stringify(history));
      return {ok:true,reference:order.reference,attachments:order.blobs.length};
    }catch{
      return {ok:false,reference:order.reference,message:'Google Mail could not confirm delivery. Contact Blackbeard with your reference.'};
    }
  }finally{lock.releaseLock();}
}
