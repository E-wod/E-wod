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
const order={name:'Test Customer',email:'customer@example.com',honey:'',product:'Custom hoodie',reference:'test-order-000001',quote:'Price: $49.00',settings:{config:{product:'hoodie',size:'L',color:'black',quantity:1,front:[{}],back:[{}]},quote:{base:3500,front:700,back:700,unit:4900,quantity:1,total:4900,frontLabel:'Center chest',backLabel:'Full back'},artworkFiles:{front:[{file:'front-1-image.png'}],back:[{file:'back-1-image.webp'}]}},files};
const endpoint='https://script.google.com/macros/s/test-identifier/exec';
function runtime({throwMail=false,quota=100}={}){
 const sent=[],props={};
 const env={ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})},Utilities:{base64Decode:s=>Array.from(Buffer.from(s,'base64')),newBlob:(bytes,type,name)=>({bytes:Buffer.from(bytes),type,name,getName:()=>name})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]||null,setProperty:(k,v)=>{props[k]=v}})},MailApp:{getRemainingDailyQuota:()=>quota,sendEmail:m=>{if(throwMail)throw Error('internal mail failure');sent.push(m)}}};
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
 assert.equal(result.attachments,4);assert.equal(rt.sent.length,1);const m=rt.sent[0];assert.equal(m.to,'mrericsouza@gmail.com');assert.equal(m.cc,undefined);assert.equal(m.bcc,undefined);assert.equal(m.replyTo,order.email);assert.match(m.body,/Estimated merchandise subtotal: \$49\.00/);assert.match(m.htmlBody,/New apparel invoice request/);assert.match(m.htmlBody,/\$49\.00/);assert.doesNotMatch(m.body,/Design settings:|"config"/);assert.doesNotMatch(m.htmlBody,/"config"/);assert.equal(m.attachments.length,5);assert.deepEqual(Array.from(m.attachments.slice(0,2),a=>a.name),['front-mockup.jpg','back-mockup.jpg']);const spec=m.attachments.at(-1);assert.equal(spec.name,'design-specification.json');assert.equal(spec.type,'application/json');assert.deepEqual(JSON.parse(spec.bytes),{reference:order.reference,product:order.product,...order.settings});
 for(let i=0;i<files.length;i++){const attachment=m.attachments.find(a=>a.name===files[i].name);assert.equal(attachment.type,files[i].blob.type);assert.deepEqual(attachment.bytes,Buffer.from(await files[i].blob.arrayBuffer()))}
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

test('escapes customer and print labels in HTML and refuses inconsistent quotes',async()=>{
 const p=await mail.buildPayload(order),rt=runtime();
 const settings={...p.settings,quote:{...p.settings.quote,frontLabel:'<b>Injected</b>'}};
 assert.equal(rt.post({...p,settings:{...settings,quote:{...settings.quote,total:5}}}).ok,false);
 assert.equal(rt.post({...p,name:'<img src=x>',settings}).ok,true);
 assert.match(rt.sent[0].htmlBody,/&lt;img src=x&gt;/);
 assert.match(rt.sent[0].htmlBody,/&lt;b&gt;Injected&lt;\/b&gt;/);
 assert.doesNotMatch(rt.sent[0].htmlBody,/<img src=x>|<b>Injected/);
});
test('blank garments keep both mockups and spec, with no original artwork',async()=>{
 const p=await mail.buildPayload({...order,files:files.slice(2),settings:{config:{product:'hoodie',size:'L',color:'black',quantity:1,front:[],back:[]},quote:{base:3500,front:0,back:0,unit:3500,quantity:1,total:3500,frontLabel:'No print',backLabel:'No print'},artworkFiles:{front:[],back:[]}}});
 const rt=runtime();assert.equal(rt.post(p).attachments,2);assert.equal(rt.sent[0].attachments.length,3);assert.match(rt.sent[0].body,/No print/);
});


test('carbon fiber quotes use the same fixed recipient and real front/rear mockups with clean email',async()=>{
 const k=require('../products/kits.js'),rt=runtime(),config={vehicle:'viper',hood:'sleek',front:'race',skirts:'aggressive',rear:'race'};
 const kit=k.quoteData(config,{name:'TEST Customer',email:'customer@example.com',notes:'Keep factory roof <b>not markup</b>'},'test-kit-000001',files.slice(2));
 const payload=await mail.buildPayload(kit);
 assert.equal(payload.kind,'kit');
 const result=await mail.send(kit,{endpoint,fetcher:async(url,opts)=>({ok:true,json:async()=>rt.post(JSON.parse(opts.body))})});
 assert.equal(result.attachments,2);const m=rt.sent[0];assert.equal(m.to,'mrericsouza@gmail.com');assert.equal(m.replyTo,'customer@example.com');
 assert.match(m.subject,/Carbon fiber quote — 1996 Dodge Viper RT\/10/);assert.match(m.body,/Front bumper: Grand Prix race spec/);assert.match(m.body,/Side skirts: Aggressive rugged/);assert.match(m.body,/Hood: Sleek smooth/);assert.match(m.body,/Rear bumper: Grand Prix race spec/);
 assert.match(m.body,/pricing|price/);assert.match(m.htmlBody,/&lt;b&gt;not markup&lt;\/b&gt;/);assert.doesNotMatch(m.htmlBody,/<b>not markup<\/b>/);
 assert.deepEqual(Array.from(m.attachments,a=>a.name),['front-mockup.jpg','back-mockup.jpg','design-specification.json']);
 assert.deepEqual(JSON.parse(m.attachments[2].bytes).config,config);
 for(const f of kit.files)assert.deepEqual(m.attachments.find(a=>a.name===f.name).bytes,Buffer.from(await f.blob.arrayBuffer()));
 assert.equal(rt.post(payload).ok,true);assert.equal(rt.sent.length,1);
});
test('kit validation rejects fake styles, malformed vehicle, original artwork and missing view',async()=>{
 const k=require('../products/kits.js'),rt=runtime(),kit=k.quoteData({vehicle:'charger'},{name:'Test',email:'customer@example.com'},'test-kit-000002',files.slice(2));
 await assert.rejects(mail.buildPayload({...kit,files:files.slice(1)}),/Both vehicle mockups/);
 const p=await mail.buildPayload(kit);
 for(const bad of [{...p,settings:{...p.settings,config:{...p.settings.config,hood:'constructor'}}},{...p,settings:{...p.settings,config:{...p.settings.config,vehicle:'__proto__'}}},{...p,attachments:p.attachments.slice(0,1)},{...p,kind:'unknown'}, {...p,settings:{...p.settings,notes:'x'.repeat(1001)}}])assert.equal(rt.post(bad).ok,false);
 assert.equal(rt.sent.length,0);
});
test('already deployed apparel clients without kind keep working',async()=>{
 const p=await mail.buildPayload(order);delete p.kind;const rt=runtime();
 assert.equal(rt.post(p).ok,true);assert.match(rt.sent[0].subject,/Invoice request/);
});


test('editable text specification and transparent text artwork travel with both mockups',async()=>{
 const text={value:'BLACKBEARD',font:'serif',color:'red',fontFamily:'"BB Classic Serif", Georgia, "Times New Roman", serif',ink:'#ad2938'};
 const layer={kind:'text',text,placement:'center',scale:75,pattern:'grid',x:0,y:0,waveform:'sine',waveCycles:1,waveIntensity:60,horizontalZigzag:70,verticalZigzag:50,zigzagPattern:'alternating-adjacent-motifs',phaseX:0,phaseY:0,cols:7,rows:8};
 const textFile={blob:new Blob([png],{type:'image/png'}),name:'front-1-text.png',kind:'original'};
 const request={...order,reference:'text-apparel-000001',files:[textFile,...files.slice(2)],settings:{config:{product:'hoodie',size:'L',color:'black',quantity:1,front:[layer],back:[]},quote:{base:3500,front:700,back:0,unit:4200,quantity:1,total:4200,frontLabel:'All-over mosaic',backLabel:'No print'},artworkFiles:{front:[{file:textFile.name,kind:'text',text}],back:[]}}};
 const rt=runtime();
 const result=await mail.send(request,{endpoint,fetcher:async(url,opts)=>({ok:true,json:async()=>rt.post(JSON.parse(opts.body))})});
 assert.equal(result.attachments,3);
 const m=rt.sent[0];assert.equal(m.to,'mrericsouza@gmail.com');
 const art=m.attachments.find(a=>a.name===textFile.name);
 assert.equal(art.type,'image/png');assert.deepEqual(art.bytes,Buffer.from(png));
 const spec=JSON.parse(m.attachments.find(a=>a.name==='design-specification.json').bytes);
 assert.deepEqual(spec.config.front[0],layer);
 assert.doesNotMatch(m.body,/"config":/);
});
