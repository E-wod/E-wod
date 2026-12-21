const test=require('node:test');
const assert=require('node:assert/strict');
const mail=require('../products/invoice-mail.js');
class Transfer { constructor(){ this.files=[];this.items={add:f=>this.files.push(f)}; } }
const doc={createElement:tag=>({tag,children:[],append(child){this.children.push(child)}})};
const png=new File([Uint8Array.from([137,80,78,71,13,10,26,10])],'art.png',{type:'image/png'});
const webp=new File(['original webp bytes'],'other.webp',{type:'image/webp'});
const jpg=new Blob(['preview bytes'],{type:'image/jpeg'});
const files=[{blob:png,name:'front-1-art.png',kind:'original'},{blob:webp,name:'back-1-other.webp',kind:'original'},...['front','back'].map(side=>({blob:jpg,name:side+'-mockup.jpg',kind:'mockup'}))];
const data={name:'Sample Customer',email:'customer@example.com',product:'Hoodie',reference:'test',quote:'Base $35; total $49',settings:{config:{size:'XL'},artworkFiles:{front:['front-1-art.png'],back:['back-1-other.webp']}},files};
test('native multipart form delivers directly to fixed recipient and attaches every file byte-for-byte',async()=>{
 const form=mail.prepareForm(data,doc,Transfer,File);
 assert.equal(form.action,'https://formsubmit.co/mrericsouza@gmail.com');assert.equal(form.method,'POST');assert.equal(form.enctype,'multipart/form-data');
 const inputs=form.children.filter(x=>x.type==='file');assert.equal(inputs.length,4);assert.equal(new Set(inputs.map(x=>x.name)).size,4);
 for(let i=0;i<inputs.length;i++){const file=inputs[i].files[0];assert.equal(file.name,files[i].name);assert.equal(file.type,files[i].blob.type);assert.deepEqual(Buffer.from(await file.arrayBuffer()),Buffer.from(await files[i].blob.arrayBuffer()));}
 const fields=Object.fromEntries(form.children.filter(x=>x.type==='hidden').map(x=>[x.name,x.value]));
 assert.equal(fields.email,data.email);assert.equal(fields._replyto,data.email);assert.equal(fields.message,data.quote);assert.deepEqual(JSON.parse(fields.design_settings),data.settings);assert.equal(fields._captcha,undefined);
});
test('no missing mockup accepted',()=>assert.throws(()=>mail.prepareForm({...data,files:files.filter(f=>f.name!=='back-mockup.jpg')},doc,Transfer,File),/Both garment mockups/));
test('10 MB combined hard limit',()=>{
 const make=n=>[{blob:new Blob([new Uint8Array(n)],{type:'image/png'}),name:'original.png',kind:'original'},...files.slice(2)];
 assert.doesNotThrow(()=>mail.prepareForm({...data,files:make(mail.MAX_BYTES-jpg.size*2)},doc,Transfer,File));
 assert.throws(()=>mail.prepareForm({...data,files:make(mail.MAX_BYTES-jpg.size*2+1)},doc,Transfer,File),/10 MB or less/);
});
test('browser without DataTransfer does not silently drop attachments',()=>assert.throws(()=>mail.prepareForm(data,doc,undefined,File),/cannot attach/));
test('blank garment side still has a mockup',()=>assert.equal(mail.prepareForm({...data,files:files.slice(2)},doc,Transfer,File).children.filter(x=>x.type==='file').length,2));
