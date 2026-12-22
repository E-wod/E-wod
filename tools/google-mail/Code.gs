/**
 * Blackbeard Graphics invoice mailer — Google Apps Script (V8).
 * Deploy as the owner, access Anyone. Only MailApp send permission is required.
 * No recipient, subject, CC or BCC is accepted from the public request.
 */
const BB_RECIPIENT='mrericsouza@gmail.com';
const BB_MAX_BYTES=10000000;
const BB_MAX_BODY=13600000;
const BB_LIMIT_HOUR=10;
const BB_LIMIT_DAY=40;
const BB_TYPES=['image/png','image/jpeg','image/webp'];
const BB_PRODUCTS=['Custom T-shirt','Custom hoodie','Custom boxer briefs'];
const BB_STATE_KEY='blackbeard-mail-state-v1';
function doGet(){
  return bbJson_({ok:true,service:'Blackbeard invoice mailer',version:1,emailFormat:3,kitQuotes:true});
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
  const kind=p.kind===undefined?'apparel':p.kind;
  if(!['apparel','kit'].includes(kind))throw new Error('Invalid request type.');
  if(kind==='kit'?p.product!=='Carbon fiber body kit':!BB_PRODUCTS.includes(p.product))throw new Error('Invalid product.');
  const quote=bbText_(p.quote,30000,'quote');
  if(!p.settings||typeof p.settings!=='object'||Array.isArray(p.settings))throw new Error('Design configuration is missing.');
  const summary=kind==='kit'?bbKitSummary_(p.settings):bbSummary_(p.product,p.settings);
  const settings=JSON.stringify(kind==='kit'?{config:summary.config,notes:summary.notes}:p.settings,null,2);
  if(settings.length>60000)throw new Error('Design configuration is too large.');
  const mockupError=kind==='kit'?'Both vehicle mockups are required.':'Both garment mockups are required.';
  if(!Array.isArray(p.attachments)||p.attachments.length<2||p.attachments.length>(kind==='kit'?2:14))throw new Error(mockupError);
  const names=new Set(),mockups=new Set(),blobs=[];
  let total=0;
  for(const f of p.attachments){
    if(!f||!['original','mockup'].includes(f.kind)||!BB_TYPES.includes(f.type)||!Number.isInteger(f.bytes)||f.bytes<1||f.bytes>BB_MAX_BYTES||typeof f.name!=='string'||! /^[a-zA-Z0-9._-]{1,130}$/.test(f.name)||names.has(f.name))throw new Error('Invalid image attachment.');
    names.add(f.name);total+=f.bytes;
    if(total>BB_MAX_BYTES)throw new Error('Combined image attachments exceed 10 MB.');
    const requiredSuffix=f.type==='image/png'?/\.png$/i:f.type==='image/jpeg'?/\.jpe?g$/i:/\.webp$/i;
    if(!requiredSuffix.test(f.name))throw new Error('Image filename does not match its type.');
    if(f.kind==='mockup'){
      if(f.type!=='image/jpeg'||!['front-mockup.jpg','back-mockup.jpg'].includes(f.name))throw new Error('Invalid mockup.');
      mockups.add(f.name);
    }else if(kind==='kit'||!/^(front|back)-[1-6]-/.test(f.name))throw new Error('Invalid original artwork filename.');
    if(typeof f.base64!=='string'||f.base64.length!==4*Math.ceil(f.bytes/3)||!/^[A-Za-z0-9+/]*={0,2}$/.test(f.base64))throw new Error('Incomplete image data.');
    let bytes;try{bytes=Utilities.base64Decode(f.base64)}catch{throw new Error('Invalid image data.')}
    if(bytes.length!==f.bytes||!bbImageMatches_(bytes,f.type))throw new Error('Image data did not match the file type.');
    blobs.push(Utilities.newBlob(bytes,f.type,f.name));
  }
  if(mockups.size!==2)throw new Error(mockupError);
  return {reference,name,email,kind,product:p.product,quote,settings,summary,blobs};
}

function bbEscape_(value){
  return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function bbMoney_(cents){return '$'+(cents/100).toFixed(2);}
function bbSummary_(product,settings){
  const c=settings.config,q=settings.quote;
  const key=BB_PRODUCTS.indexOf(product);
  const colors={black:'Black',white:'White',heather:'Heather gray',navy:'Navy',royal:'Royal blue',red:'Red',forest:'Forest green',burgundy:'Burgundy'};
  const sizes=key===2?['S','M','L','XL','2XL']:['XS','S','M','L','XL','2XL','3XL'];
  if(!c||!q||c.product!==['tee','hoodie','underwear'][key]||!sizes.includes(c.size)||!Object.prototype.hasOwnProperty.call(colors,c.color)||!Number.isInteger(c.quantity)||c.quantity<1||c.quantity>100||!Array.isArray(c.front)||!Array.isArray(c.back)||c.front.length>6||c.back.length>6)throw new Error('Invalid garment configuration.');
  for(const k of ['base','front','back','unit','total','quantity']){
    if(!Number.isSafeInteger(q[k])||q[k]<0||q[k]>1000000)throw new Error('Invalid quote amount.');
  }
  if(q.quantity!==c.quantity||q.unit!==q.base+q.front+q.back||q.total!==q.unit*q.quantity)throw new Error('Invalid quote total.');
  const label=(side)=>c[side].length?bbText_(q[side+'Label'],100,'print description').replace(/[\r\n]/g,' '):'No print';
  return {size:c.size,color:colors[c.color],quantity:c.quantity,front:label('front'),back:label('back'),q};
}
function bbFormat_(order){
  if(order.kind==='kit')return bbFormatKit_(order);
  const s=order.summary,q=s.q,esc=bbEscape_,money=bbMoney_;
  const originalCount=order.blobs.length-2;
  const artwork=originalCount+' original artwork '+(originalCount===1?'file':'files');
  const info=[['Customer',order.name],['Email',order.email],['Garment',order.product],['Color / size',s.color+' / '+s.size],['Quantity',s.quantity]];
  const pricing=[['Base garment',money(q.base)],['Front — '+s.front,money(q.front)],['Back — '+s.back,money(q.back)],['Per garment',money(q.unit)],['Quantity',String(s.quantity)]];
  const body=['BLACKBEARD GRAPHICS','New apparel invoice request','','ORDER DETAILS',...info.map(r=>r.join(': ')),'','PRICE BREAKDOWN',...pricing.map(r=>r.join(': ')),'Estimated merchandise subtotal: '+money(q.total),'Shipping and applicable taxes are not included. No payment has been taken.','','ATTACHMENTS','Front and back garment mockups, '+artwork+', and design specification (JSON).','','Reply to this email to contact the customer.','Reference: '+order.reference].join('\n');
  const rows=(r)=>r.map(([key,val])=>'<tr><td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#5b6470;font-size:14px;vertical-align:top;">'+esc(key)+'</td><td style="padding:8px 0 8px 16px;border-bottom:1px solid #e5e7eb;color:#18202b;font-size:14px;font-weight:600;text-align:right;overflow-wrap:anywhere;">'+esc(val)+'</td></tr>').join('');
  const html='<div style="background:#f1f3f5;padding:20px 10px;font-family:Arial,Helvetica,sans-serif;color:#18202b;">'
    +'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:auto;background:#ffffff;border:1px solid #d9dde2;border-radius:10px;overflow:hidden;"><tr><td style="background:#111820;padding:24px;color:#ffffff;border-bottom:4px solid #c8a355;">'
    +'<div style="font-size:12px;letter-spacing:2px;font-weight:700;color:#e3c584;">BLACKBEARD GRAPHICS</div><div style="font-size:25px;line-height:1.25;font-weight:700;margin-top:10px;">New apparel invoice request</div></td></tr>'
    +'<tr><td style="padding:24px;"><h2 style="font-size:16px;margin:0 0 10px;">Order details</h2><table role="presentation" width="100%" cellspacing="0" cellpadding="0">'+rows(info)+'</table>'
    +'<h2 style="font-size:16px;margin:24px 0 10px;">Price breakdown</h2><table role="presentation" width="100%" cellspacing="0" cellpadding="0">'+rows(pricing)+'</table>'
    +'<div style="margin-top:16px;background:#f2f4f6;border-left:4px solid #c8a355;padding:16px;"><div style="font-size:13px;color:#5b6470;">Estimated merchandise subtotal</div><div style="font-size:30px;font-weight:700;margin-top:4px;">'+money(q.total)+'</div></div>'
    +'<p style="font-size:12px;color:#5b6470;line-height:1.5;">Shipping and applicable taxes are not included. No payment has been taken.</p>'
    +'<h2 style="font-size:16px;margin:24px 0 10px;">Attachments</h2><p style="font-size:14px;line-height:1.6;margin:0;">Front and back garment mockups<br>'+esc(artwork)+'<br>Design specification (JSON)</p>'
    +'<p style="font-size:14px;line-height:1.6;margin:24px 0 0;">Reply to this email to contact the customer.</p></td></tr>'
    +'<tr><td style="padding:16px 24px;background:#f2f4f6;font-size:11px;color:#5b6470;overflow-wrap:anywhere;">Reference: '+esc(order.reference)+'</td></tr></table></div>';
  const spec=JSON.stringify({reference:order.reference,product:order.product,...JSON.parse(order.settings)},null,2);
  return {body,html,spec,subject:'Blackbeard Graphics | Invoice request — '+order.product+' · '+s.size+' · '+money(q.total)};
}


const BB_KIT_VEHICLES={corvette:'2005 Chevrolet Corvette C6',charger:'2020 Dodge Charger',viper:'1996 Dodge Viper RT/10'};
const BB_KIT_STYLES={sleek:'Sleek smooth',aggressive:'Aggressive rugged',race:'Grand Prix race spec'};
const BB_KIT_PARTS=[['hood','Hood'],['front','Front bumper'],['skirts','Side skirts'],['rear','Rear bumper']];
function bbKitSummary_(settings){
  const c=settings.config, own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  if(!c||!own(BB_KIT_VEHICLES,c.vehicle))throw new Error('Invalid vehicle configuration.');
  const config={vehicle:c.vehicle},parts=[];
  for(const [key,label] of BB_KIT_PARTS){
    if(!own(BB_KIT_STYLES,c[key]))throw new Error('Invalid '+label+' selection.');
    config[key]=c[key];parts.push([label,BB_KIT_STYLES[c[key]]]);
  }
  const notes=settings.notes===undefined?'':settings.notes;
  if(typeof notes!=='string'||notes.length>1000)throw new Error('Invalid fitment notes.');
  const url='https://www.blackbeardgraphics.com/products/carbon-fiber/?'+Object.keys(config).map(key=>encodeURIComponent(key)+'='+encodeURIComponent(config[key])).join('&');
  return {config,vehicle:BB_KIT_VEHICLES[c.vehicle],parts,notes:notes.trim(),url};
}
function bbFormatKit_(order){
  const s=order.summary,esc=bbEscape_;
  const info=[['Customer',order.name],['Email',order.email],['Vehicle',s.vehicle],...s.parts];
  const body=['BLACKBEARD GRAPHICS','New carbon fiber kit quote request','','CONFIGURATION',...info.map(r=>r.join(': ')),'','Fitment details / notes: '+(s.notes||'None provided'),'Configuration: '+s.url,'','Custom fabrication price and fitment pending review. No payment has been taken.','','ATTACHMENTS','Front and rear concept mockups and design specification (JSON).','','Reply to this email to contact the customer.','Reference: '+order.reference].join('\n');
  const rows=info.map(([key,val])=>'<tr><td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#5b6470;font-size:14px;vertical-align:top;">'+esc(key)+'</td><td style="padding:8px 0 8px 16px;border-bottom:1px solid #e5e7eb;color:#18202b;font-size:14px;font-weight:600;text-align:right;overflow-wrap:anywhere;">'+esc(val)+'</td></tr>').join('');
  const html='<div style="background:#f1f3f5;padding:20px 10px;font-family:Arial,Helvetica,sans-serif;color:#18202b;">'
    +'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:auto;background:#fff;border:1px solid #d9dde2;border-radius:10px;overflow:hidden;"><tr><td style="background:#111820;padding:24px;color:#fff;border-bottom:4px solid #c8a355;">'
    +'<div style="font-size:12px;letter-spacing:2px;font-weight:700;color:#e3c584;">BLACKBEARD GRAPHICS</div><div style="font-size:25px;line-height:1.25;font-weight:700;margin-top:10px;">New carbon fiber kit quote request</div></td></tr>'
    +'<tr><td style="padding:24px;"><h2 style="font-size:16px;margin:0 0 10px;">Customer and configuration</h2><table role="presentation" width="100%" cellspacing="0" cellpadding="0">'+rows+'</table>'
    +'<h2 style="font-size:16px;margin:24px 0 10px;">Fitment notes</h2><p style="font-size:14px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;">'+esc(s.notes||'None provided')+'</p>'
    +'<p style="margin:18px 0;"><a href="'+esc(s.url)+'" style="color:#806027;font-weight:700;">Open saved configuration</a></p>'
    +'<div style="margin-top:16px;background:#f2f4f6;border-left:4px solid #c8a355;padding:16px;font-weight:700;">Custom fabrication price and fitment pending review.</div><p style="font-size:12px;color:#5b6470;">No payment has been taken.</p>'
    +'<h2 style="font-size:16px;margin:24px 0 10px;">Attachments</h2><p style="font-size:14px;line-height:1.6;">Front and rear concept mockups<br>Design specification (JSON)</p><p style="font-size:14px;">Reply to this email to contact the customer.</p></td></tr>'
    +'<tr><td style="padding:16px 24px;background:#f2f4f6;font-size:11px;color:#5b6470;overflow-wrap:anywhere;">Reference: '+esc(order.reference)+'</td></tr></table></div>';
  const spec=JSON.stringify({reference:order.reference,product:order.product,kind:'kit',...JSON.parse(order.settings)},null,2);
  return {body,html,spec,subject:'Blackbeard Graphics | Carbon fiber quote — '+s.vehicle};
}

function bbDeliver_(order){
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(10000))return {ok:false,reference:order.reference,message:'The mail service is busy. Please retry.'};
  try{
    const prop=PropertiesService.getScriptProperties(),now=Date.now();
    let history;try{history=JSON.parse(prop.getProperty(BB_STATE_KEY)||'[]')}catch{history=[]}
    if(!Array.isArray(history))history=[];
    history=history.filter(x=>x&&typeof x.time==='number'&&now-x.time<86400000);
    const previous=history.find(x=>x.reference===order.reference);
    if(previous){
      if(previous.sent)return {ok:true,reference:order.reference,attachments:previous.attachments};
      return {ok:false,reference:order.reference,message:'The earlier attempt could not be confirmed. Contact Blackbeard with your reference instead of resubmitting.'};
    }
    if(history.length>=BB_LIMIT_DAY||history.filter(x=>now-x.time<3600000).length>=BB_LIMIT_HOUR||MailApp.getRemainingDailyQuota()<1)return {ok:false,reference:order.reference,message:'The mail service has reached its temporary capacity. Please try later.'};
    const entry={reference:order.reference,time:now,attachments:order.blobs.length,sent:false};
    history.push(entry);
    prop.setProperty(BB_STATE_KEY,JSON.stringify(history));
    try{
      const formatted=bbFormat_(order);
      const sorted=order.blobs.slice().sort((a,b)=>{
        const rank=x=>x.getName()==='front-mockup.jpg'?0:x.getName()==='back-mockup.jpg'?1:2;
        return rank(a)-rank(b);
      });
      const attachments=sorted.concat(Utilities.newBlob(formatted.spec,'application/json','design-specification.json'));
      MailApp.sendEmail({to:BB_RECIPIENT,replyTo:order.email,name:'Blackbeard Graphics',subject:formatted.subject,body:formatted.body,htmlBody:formatted.html,attachments});
      entry.sent=true;
      prop.setProperty(BB_STATE_KEY,JSON.stringify(history));
      return {ok:true,reference:order.reference,attachments:order.blobs.length};
    }catch{
      return {ok:false,reference:order.reference,message:'Google Mail could not confirm delivery. Contact Blackbeard with your reference.'};
    }
  }finally{lock.releaseLock();}
}

