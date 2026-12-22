/* Blackbeard Gmail attachment transport. The endpoint is a public write-only Apps Script web app. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.BlackbeardInvoiceMail=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const MAX_BYTES=10_000_000;
  // Public, fixed-recipient, owner-authorized Apps Script mail endpoint.
  const ENDPOINT='https://script.google.com/macros/s/AKfycbwf_wbxUF-MlF8rtsVYxDO4LJfW7k20_XzPZWgcBDPvQMx9Rtk92dDKP44qbeMB0tDJZw/exec';
  const types=['image/png','image/jpeg','image/webp'];
  const totalBytes=files=>files.reduce((sum,f)=>sum+f.blob.size,0);
  function configured(endpoint=ENDPOINT){
    return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint);
  }
  async function encode(blob){
    const bytes=new Uint8Array(await blob.arrayBuffer()),chunks=[];
    for(let offset=0;offset<bytes.length;offset+=32768)chunks.push(String.fromCharCode(...bytes.subarray(offset,offset+32768)));
    return btoa(chunks.join(''));
  }
  async function buildPayload(data){
    const {files,name,email,honey,product,reference,quote,settings}=data;
    const kind=data.kind==='kit'?'kit':'apparel';
    const mockupError=kind==='kit'?'Both vehicle mockups are required.':'Both garment mockups are required.';
    if(!Array.isArray(files)||files.length<2||files.length>14)throw new Error(mockupError);
    if(new Set(files.map(f=>f.name)).size!==files.length||!['front-mockup.jpg','back-mockup.jpg'].every(name=>files.some(f=>f.name===name&&f.kind==='mockup'&&f.blob?.type==='image/jpeg')))throw new Error(mockupError);
    if(kind==='kit'&&(files.length!==2||files.some(f=>f.kind!=='mockup')))throw new Error(mockupError);
    if(files.some(f=>!f.blob||!Number.isInteger(f.blob.size)||f.blob.size<1||!types.includes(f.blob.type)||!['mockup','original'].includes(f.kind)))throw new Error('An image attachment could not be prepared.');
    if(totalBytes(files)>MAX_BYTES)throw new Error('All original images plus both mockups must be 10 MB or less. Remove an image or upload smaller files; no artwork has been sent.');
    const attachments=[];
    for(const item of files)attachments.push({name:item.name,type:item.blob.type,kind:item.kind,bytes:item.blob.size,base64:await encode(item.blob)});
    return {version:1,kind,name,email,honey,product,reference,quote,settings,attachments};
  }
  async function send(data,{endpoint=ENDPOINT,fetcher=fetch}={}){
    if(!configured(endpoint))throw new Error('Invoice delivery is not configured yet. Please contact Blackbeard Graphics; your design is still here.');
    const payload=await buildPayload(data);
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),90_000);
    let response,result;
    try{
      // A safelisted request avoids an OPTIONS preflight against Apps Script.
      // Do not use no-cors: opaque responses cannot confirm successful delivery.
      response=await fetcher(endpoint,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(payload),credentials:'omit',redirect:'follow',signal:controller.signal});
      if(!response.ok)throw new Error('Request failed');
      result=await response.json();
    }catch{
      throw new Error('Delivery could not be confirmed. Your design is still here. Retry using this same request, or contact Blackbeard with reference '+data.reference+'.');
    }finally{clearTimeout(timeout);}
    if(result?.ok!==true||result.reference!==data.reference||result.attachments!==payload.attachments.length){
      const reason=typeof result?.message==='string'?result.message:'Delivery was not confirmed.';
      throw new Error(reason+' Your design is still here. Reference: '+data.reference+'.');
    }
    return result;
  }
  return Object.freeze({MAX_BYTES,ENDPOINT,configured,totalBytes,buildPayload,send});
});

