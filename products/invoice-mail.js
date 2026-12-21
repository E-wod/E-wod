/* FormSubmit's native multipart form preserves every original file and mockup. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.BlackbeardInvoiceMail=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const MAX_BYTES=10_000_000;
  const RECIPIENT='mrericsouza@gmail.com';
  const ENDPOINT='https://formsubmit.co/'+RECIPIENT;
  function totalBytes(files){return files.reduce((sum,f)=>sum+f.blob.size,0);}
  function prepareForm(data,document,DataTransferClass,FileClass){
    const files=data.files;
    if(!Array.isArray(files)||files.length<2||files.length>14)throw new Error('The request is missing its garment mockups.');
    if(!['front-mockup.jpg','back-mockup.jpg'].every(name=>files.some(f=>f.name===name&&f.kind==='mockup')))throw new Error('Both garment mockups are required.');
    if(files.some(f=>!f.blob||!Number.isInteger(f.blob.size)||f.blob.size<1||!['image/png','image/jpeg','image/webp'].includes(f.blob.type)))throw new Error('An image attachment could not be prepared.');
    if(totalBytes(files)>MAX_BYTES)throw new Error('All original images plus both mockups must be 10 MB or less. Remove an image or upload smaller files; no artwork has been sent.');
    if(typeof DataTransferClass!=='function'||typeof FileClass!=='function')throw new Error('This browser cannot attach files automatically. Try an updated Chrome or Safari browser.');
    const form=document.createElement('form');
    form.action=ENDPOINT;form.method='POST';form.enctype='multipart/form-data';form.hidden=true;
    const field=(name,value)=>{const input=document.createElement('input');input.type='hidden';input.name=name;input.value=String(value);form.append(input);};
    field('name',data.name);field('email',data.email);field('_replyto',data.email);
    field('_subject','Blackbeard Graphics apparel invoice request — '+data.product);
    field('_template','table');field('_honey',data.honey||'');
    field('reference',data.reference);field('message',data.quote);
    field('design_settings',JSON.stringify(data.settings,null,2));
    if(data.next)field('_next',data.next);
    files.forEach((item,i)=>{
      const input=document.createElement('input');input.type='file';input.name='attachment_'+(i+1);
      const transfer=new DataTransferClass();
      transfer.items.add(new FileClass([item.blob],item.name,{type:item.blob.type}));
      input.files=transfer.files;
      if(input.files.length!==1||input.files[0].size!==item.blob.size)throw new Error('An attachment could not be added. Your design is still here; try again.');
      form.append(input);
    });
    return form;
  }
  return Object.freeze({MAX_BYTES,RECIPIENT,ENDPOINT,totalBytes,prepareForm});
});
