(() => {
  'use strict';
  const root = document.querySelector('[data-apparel]');
  if (!root) return;
  const $ = id => document.getElementById(id);
  const garment = $('garment-preview'), G = garment.getContext('2d', {willReadFrequently:true}),
    canvas = $('artwork-preview'), ctx = canvas.getContext('2d'), stage = $('apparel-stage');
  const zone = $('upload-zone'), fileInput = $('artwork-input'), area = $('artwork-area');
  const size = $('artwork-scale'), horizontal = $('artwork-x'), vertical = $('artwork-y'),
    position = $('print-placement'), status = $('artwork-status'), clear = $('clear-artwork'),
    copy = $('copy-artwork'), save = $('save-preview'), pattern = $('artwork-pattern'),
    cols = $('grid-columns'), rows = $('grid-rows');
  const W=900,H=900;
  const palettes = {
    black:['Black',[25,25,27]],white:['White',[235,233,227]],heather:['Heather gray',[150,153,154]],
    navy:['Navy',[25,45,78]],royal:['Royal blue',[36,91,170]],red:['Red',[173,41,56]],
    forest:['Forest green',[35,90,64]],burgundy:['Burgundy',[104,31,57]]
  };
  const pricing=window.BlackbeardPricing, layouts=pricing.layouts;
  const options=side=>layouts[root.dataset.apparel][side];
  const fresh=side=>({art:null,name:'',placement:options(side)[0][0],scale:75,x:0,y:0,pattern:'single',cols:3,rows:3,version:0});
  const state={front:fresh('front'),back:fresh('back')};
  let current='front',color='black',drag=null;
  const sources={};
  const active=()=>state[current], other=()=>current==='front'?'back':'front';
  const upper=s=>s.charAt(0).toUpperCase()+s.slice(1);
  const region=()=>options(current).find(item=>item[0]===active().placement)[2];
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

  const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
  function designForQuote(side){
    const a=state[side];
    if(!a.art)return null;
    return {placement:a.placement,scale:a.scale,x:a.x,y:a.y,pattern:a.pattern,cols:a.cols,rows:a.rows,
      width:a.art.naturalWidth,height:a.art.naturalHeight};
  }
  function quoteConfig(){
    return {product:root.dataset.apparel,size:$('garment-size').value,color,quantity:Number($('garment-quantity').value),front:designForQuote('front'),back:designForQuote('back')};
  }
  function updateQuote(){
    let q;
    try { q=pricing.quote(quoteConfig()); }
    catch { $('order-total').textContent='—';$('live-total').textContent='—';$('price-quantity').textContent='—';$('unit-price').textContent='—';$('invoice-open').disabled=true;return null; }
    $('base-price').textContent=money(q.base);$('front-price').textContent=money(q.front);$('back-price').textContent=money(q.back);
    $('price-quantity').textContent='× '+q.quantity;$('unit-price').textContent=money(q.unit);
    $('order-total').textContent=money(q.total);$('live-total').textContent=money(q.total);
    $('invoice-open').disabled=false;return q;
  }
  function garmentImage(side) {
    const image = new Image();
    image.onload = () => {
      const scratch=document.createElement('canvas');scratch.width=W;scratch.height=H;
      const c=scratch.getContext('2d',{willReadFrequently:true});c.drawImage(image,0,0,W,H);
      const pixels=c.getImageData(0,0,W,H),hist=new Uint32Array(256);let count=0;
      for(let i=0;i<pixels.data.length;i+=4){
        if(pixels.data[i+3]<220)continue;
        const l=Math.round(.2126*pixels.data[i]+.7152*pixels.data[i+1]+.0722*pixels.data[i+2]);
        hist[l]++;count++;
      }
      let acc=0,median=25;for(let j=0;j<256;j++){acc+=hist[j];if(acc>=count/2){median=j;break;}}
      sources[side]={pixels,median:Math.max(8,median)};
      if(current===side) paintGarment();
    };
    image.onerror=()=>{if(current===side)status.textContent='Garment preview could not load.';};
    image.src='/img/products/'+root.dataset.apparel+'-'+side+'.webp';
  }
  function paintGarment() {
    G.clearRect(0,0,W,H);
    const src=sources[current]; if(!src)return;
    if(color==='black') G.putImageData(src.pixels,0,0);
    else {
      const out=G.createImageData(W,H), a=src.pixels.data,b=out.data,base=palettes[color][1];
      for(let i=0;i<a.length;i+=4){
        if(!a[i+3])continue;
        const lum=.2126*a[i]+.7152*a[i+1]+.0722*a[i+2];
        // Normalize the source fabric's lighting; retain seams, folds and textile grain.
        const ratio=clamp(lum/src.median,.12,3.7);
        const shade=ratio<1?Math.pow(ratio,.55):Math.pow(ratio,.34);
        for(let ch=0;ch<3;ch++){
          const c=base[ch]; b[i+ch]=clamp(shade<1?c*shade:c+(255-c)*(shade-1)*.35,0,255);
        }
        b[i+3]=a[i+3];
      }
      G.putImageData(out,0,0);
    }
    garment.setAttribute('aria-label',palettes[color][0]+' garment '+current+' preview');
    $('preview-description').textContent=upper(current)+' preview · '+palettes[color][0];
    save.disabled=!active().art;
  }
  function dimensions() {
    const a=active(),[x,y,w,h]=region(),rw=w*W,rh=h*H;
    if(!a.art)return null;
    let dw,dh;
    if(a.pattern==='grid') {dw=rw*a.scale/100;dh=rh*a.scale/100;}
    else {const r=Math.min(rw/a.art.naturalWidth,rh/a.art.naturalHeight)*a.scale/100;dw=a.art.naturalWidth*r;dh=a.art.naturalHeight*r;}
    const dx=x*W+(rw-dw)*(1+a.x/100)/2,dy=y*H+(rh-dh)*(1+a.y/100)/2;
    return {dx,dy,dw,dh,freeX:rw-dw,freeY:rh-dh};
  }
  function draw() {
    const a=active(), [x,y,w,h]=region();
    Object.assign(area.style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'});
    ctx.clearRect(0,0,W,H); area.hidden=!!a.art; stage.classList.toggle('has-artwork',!!a.art);
    updateQuote();
    if(!a.art)return;
    const {dx,dy,dw,dh}=dimensions();
    ctx.save();
    ctx.beginPath();ctx.rect(x*W,y*H,w*W,h*H);ctx.clip();
    if(a.pattern==='grid'){
      const tw=dw/a.cols,th=dh/a.rows;
      const r=Math.min(tw*.86/a.art.naturalWidth,th*.86/a.art.naturalHeight);
      const iw=a.art.naturalWidth*r,ih=a.art.naturalHeight*r;
      for(let row=0;row<a.rows;row++) for(let col=0;col<a.cols;col++) {
        ctx.drawImage(a.art,dx+col*tw+(tw-iw)/2,dy+row*th+(th-ih)/2,iw,ih);
      }
    } else ctx.drawImage(a.art,dx,dy,dw,dh);
    ctx.restore();
  }
  function sync(){
    const a=active();
    position.replaceChildren(...options(current).map(([v,label])=>new Option(label,v,v===a.placement,v===a.placement)));
    size.value=a.scale;horizontal.value=a.x;vertical.value=a.y;$('scale-output').textContent=a.scale+'%';
    pattern.value=a.pattern;cols.value=a.cols;rows.value=a.rows;$('grid-options').hidden=a.pattern!=='grid';
    status.textContent=a.art?a.name+' · '+a.art.naturalWidth+' × '+a.art.naturalHeight:'No artwork selected';
    [size,horizontal,vertical,clear,copy].forEach(el=>el.disabled=!a.art);
    save.disabled=!a.art||!sources[current];
    copy.textContent='Copy artwork to '+other();$('upload-side').textContent='· '+upper(current);
    document.querySelectorAll('[data-side]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.side===current)));
    fileInput.value='';draw();paintGarment();
  }
  function read(file){
    if(!file)return;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20*1024*1024){status.textContent='Choose a PNG, JPG or WebP image under 20 MB.';fileInput.value='';return;}
    const side=current,a=state[side],token=++a.version,url=URL.createObjectURL(file),image=new Image();
    status.textContent='Opening image…';
    image.onload=()=>{URL.revokeObjectURL(url);if(token!==a.version)return;
      a.art=image;a.name=file.name;a.scale=75;a.x=0;a.y=0;if(side===current)sync();};
    image.onerror=()=>{URL.revokeObjectURL(url);if(token!==a.version)return;if(side===current){status.textContent='This image could not be opened. Choose another file.';fileInput.value='';}};
    image.src=url;
  }
  document.querySelectorAll('[data-side]').forEach(btn=>btn.addEventListener('click',()=>{current=btn.dataset.side;drag=null;sync();}));
  document.querySelectorAll('[data-color]').forEach(btn=>btn.addEventListener('click',()=>{
    color=btn.dataset.color;$('color-name').textContent=palettes[color][0];
    document.querySelectorAll('[data-color]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.color===color)));paintGarment();updateQuote();
  }));
  fileInput.addEventListener('change',()=>read(fileInput.files[0]));
  ['dragenter','dragover'].forEach(event=>zone.addEventListener(event,e=>{e.preventDefault();zone.classList.add('is-dragging');}));
  ['dragleave','drop'].forEach(event=>zone.addEventListener(event,e=>{e.preventDefault();zone.classList.remove('is-dragging');}));
  zone.addEventListener('drop',e=>read(e.dataTransfer.files[0]));
  $('sample-artwork').addEventListener('click',()=>{
    const side=current,a=state[side],token=++a.version,image=new Image();
    status.textContent='Opening sample design…';
    image.onload=()=>{if(token!==a.version)return;a.art=image;a.name='Blackbeard sample design';a.scale=75;a.x=0;a.y=0;if(side===current)sync();};
    image.onerror=()=>{if(side===current)status.textContent='Sample could not be loaded.';};
    image.src='/img/blackbeard-still.webp';
  });
  clear.addEventListener('click',()=>{const a=active();a.version++;a.art=null;a.name='';sync();});
  copy.addEventListener('click',()=>{const a=active(),b=state[other()];b.version++;b.art=a.art;b.name=a.name;b.scale=a.scale;b.pattern=a.pattern;b.cols=a.cols;b.rows=a.rows;b.x=0;b.y=0;current=other();sync();});
  position.addEventListener('change',()=>{const a=active();a.placement=position.value;a.x=0;a.y=0;sync();});
  pattern.addEventListener('change',()=>{active().pattern=pattern.value;sync();});
  cols.addEventListener('change',()=>{active().cols=Number(cols.value);draw();});
  rows.addEventListener('change',()=>{active().rows=Number(rows.value);draw();});
  [size,horizontal,vertical].forEach(el=>el.addEventListener('input',()=>{const a=active();a.scale=Number(size.value);a.x=Number(horizontal.value);a.y=Number(vertical.value);$('scale-output').textContent=a.scale+'%';draw();}));
  canvas.addEventListener('pointerdown',e=>{if(!active().art)return;const d=dimensions(),b=canvas.getBoundingClientRect();const x=(e.clientX-b.left)/b.width*W,y=(e.clientY-b.top)/b.height*H;if(x<d.dx||x>d.dx+d.dw||y<d.dy||y>d.dy+d.dh)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:active().x,startY:active().y,d,b};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const a=active();if(drag.d.freeX>0)a.x=clamp(Math.round(drag.startX+(e.clientX-drag.x)/drag.b.width*W*200/drag.d.freeX),-100,100);if(drag.d.freeY>0)a.y=clamp(Math.round(drag.startY+(e.clientY-drag.y)/drag.b.height*H*200/drag.d.freeY),-100,100);horizontal.value=a.x;vertical.value=a.y;draw();});
  ['pointerup','pointercancel','lostpointercapture'].forEach(event=>canvas.addEventListener(event,()=>{drag=null;}));
  save.addEventListener('click',()=>{
    if(!active().art||!sources[current])return;
    const result=document.createElement('canvas');result.width=W;result.height=H;const output=result.getContext('2d');
    const background=output.createRadialGradient(W/2,H/2,0,W/2,H/2,W*.72);background.addColorStop(0,'#4b4d50');background.addColorStop(1,'#24272a');output.fillStyle=background;output.fillRect(0,0,W,H);
    output.drawImage(garment,0,0);output.drawImage(canvas,0,0);const name='blackbeard-'+root.dataset.apparel+'-'+current+'-'+color+'-mockup.png';
    result.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');
  });
  const invoiceDialog=$('invoice-dialog');
  let invoiceSnapshot=null;
  const colorLabel=()=>palettes[color][0];
  function artworkLabel(side){
    const a=state[side];
    if(!a.art)return 'No print';
    const label=options(side).find(r=>r[0]===a.placement)[1];
    return label+' • '+a.scale+'% • '+(a.pattern==='grid'?a.cols+' × '+a.rows+' grid':'single image');
  }
  function detailRow(list,label,value){
    const div=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=label;dd.textContent=value;div.append(dt,dd);list.append(div);
  }
  function buildInvoice(){
    const q=updateQuote();if(!q)return false;
    const config=quoteConfig(), details=$('invoice-details');
    invoiceSnapshot={config,q,front:artworkLabel('front'),back:artworkLabel('back'),colorName:colorLabel(),product:pricing.products[config.product].label};
    details.replaceChildren();
    detailRow(details,'Product',invoiceSnapshot.product);
    detailRow(details,'Color / Size',invoiceSnapshot.colorName+' / '+config.size);
    detailRow(details,'Quantity',String(config.quantity));
    detailRow(details,'Base garment',money(q.base));
    detailRow(details,'Front artwork',invoiceSnapshot.front+' · '+money(q.front));
    detailRow(details,'Back artwork',invoiceSnapshot.back+' · '+money(q.back));
    detailRow(details,'Per garment',money(q.unit));
    $('invoice-total').textContent=money(q.total);
    const old=current, previews=$('invoice-preview');previews.replaceChildren();
    ['front','back'].forEach(side=>{
      current=side;paintGarment();draw();
      const figure=document.createElement('figure'),mini=document.createElement('canvas'),caption=document.createElement('figcaption');
      mini.width=mini.height=450;const out=mini.getContext('2d');out.fillStyle='#323639';out.fillRect(0,0,450,450);out.drawImage(garment,0,0,450,450);out.drawImage(canvas,0,0,450,450);
      caption.textContent=upper(side);figure.append(mini,caption);previews.append(figure);
    });
    current=old;sync();
    return true;
  }
  function quoteText(){
    if(!invoiceSnapshot)return '';
    const s=invoiceSnapshot,c=s.config,q=s.q;
    return ['BLACKBEARD GRAPHICS – APPAREL QUOTE','Not an invoice or payment request.',
      'Name: '+$('invoice-name').value.trim(),'Email: '+$('invoice-email').value.trim(),
      'Product: '+s.product,'Color / size: '+s.colorName+' / '+c.size,
      'Quantity: '+c.quantity,'Base garment: '+money(q.base),'Front: '+s.front+' | '+money(q.front),
      'Back: '+s.back+' | '+money(q.back),'Per garment: '+money(q.unit),
      'Estimated merchandise subtotal: '+money(q.total),'Shipping and applicable taxes are not included.',
      'Artwork file names: '+(state.front.name||'None')+' / '+(state.back.name||'None'),
      'Please attach the original artwork and mockups to your invoice request.'].join('\n');
  }
  $('invoice-open').addEventListener('click',()=>{if(buildInvoice())invoiceDialog.showModal();});
  $('invoice-close').addEventListener('click',()=>invoiceDialog.close());
  $('invoice-download').addEventListener('click',()=>{
    if(!invoiceSnapshot)return;const blob=new Blob([quoteText()],{type:'text/plain'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='blackbeard-apparel-quote.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  $('invoice-form').addEventListener('submit',e=>{
    e.preventDefault();
    if(!invoiceSnapshot)return;
    // An external invoicing provider has not been connected. This prepares a
    // request in the customer's mail client, never an automatic paid invoice.
    $('invoice-status').textContent='Email draft prepared. Attach your artwork and send it to Blackbeard for invoice review. No payment was taken.';
    const subject='Custom apparel invoice request – '+invoiceSnapshot.product;
    window.location.href='mailto:mrericsouza@gmail.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(quoteText());
  });
  $('garment-quantity').addEventListener('input',updateQuote);
  $('garment-size').addEventListener('change',updateQuote);
  sync();garmentImage('front');garmentImage('back');
})();
