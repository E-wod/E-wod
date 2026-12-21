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
  const W=900,H=900,MAX_LAYERS=6,MOSAIC_BUFFER=8;
  const foreground=document.createElement('canvas');foreground.width=W;foreground.height=H;
  const foregroundCtx=foreground.getContext('2d');
  const cropEdges=['left','right','top','bottom'];
  const blankCrop=()=>({left:0,right:0,top:0,bottom:0});
  const palettes = {
    black:['Black',[25,25,27]],white:['White',[235,233,227]],heather:['Heather gray',[150,153,154]],
    navy:['Navy',[25,45,78]],royal:['Royal blue',[36,91,170]],red:['Red',[173,41,56]],
    forest:['Forest green',[35,90,64]],burgundy:['Burgundy',[104,31,57]]
  };
  const pricing=window.BlackbeardPricing, mosaic=window.BlackbeardMosaic, placementEngine=window.BlackbeardPlacement, layouts=pricing.layouts;
  const options=side=>layouts[root.dataset.apparel][side];
  const fresh=(side,index=0)=>({art:null,file:null,name:'',placement:options(side)[index%options(side).length][0],scale:75,x:0,y:0,pattern:'single',cols:6,rows:10,stagger:50,removeBackground:false,tolerance:34,crop:blankCrop(),tile:null});
  const freshSide=side=>({layers:[],selected:0,draft:fresh(side),pending:0});
  const state={front:freshSide('front'),back:freshSide('back')};
  let current='front',color='black',drag=null;
  const sources={};
  const active=(side=current)=>state[side].layers[state[side].selected]||state[side].draft, other=()=>current==='front'?'back':'front';
  const upper=s=>s.charAt(0).toUpperCase()+s.slice(1);
  const region=(a=active(),side=current)=>options(side).find(item=>item[0]===a.placement)[2];
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

  const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
  function prepareTile(a){
    if(!a.art)return null;
    const key=[a.removeBackground,a.tolerance,...cropEdges.map(edge=>a.crop[edge])].join('-');
    if(a.tile&&a.tile.source===a.art&&a.tile.key===key)return a.tile;
    // Non-destructive manual crop, then optional background removal and alpha trim.
    const nw=a.art.naturalWidth,nh=a.art.naturalHeight;
    const sx=Math.min(nw-1,Math.floor(nw*a.crop.left/100)),sy=Math.min(nh-1,Math.floor(nh*a.crop.top/100));
    const sw=Math.max(1,Math.ceil(nw*(100-a.crop.right)/100)-sx),sh=Math.max(1,Math.ceil(nh*(100-a.crop.bottom)/100)-sy);
    const source=document.createElement('canvas'),factor=Math.min(1,1400/Math.max(sw,sh));
    source.width=Math.max(1,Math.round(sw*factor));source.height=Math.max(1,Math.round(sh*factor));
    const c=source.getContext('2d',{willReadFrequently:true});
    c.drawImage(a.art,sx,sy,sw,sh,0,0,source.width,source.height);
    const input=c.getImageData(0,0,source.width,source.height);
    const result=mosaic.preparePixels(input.data,source.width,source.height,{remove:a.removeBackground,tolerance:a.tolerance});
    input.data.set(result.data);c.putImageData(input,0,0);
    const [x,y,w,h]=result.bounds,tile=document.createElement('canvas');
    tile.width=w;tile.height=h;tile.getContext('2d').drawImage(source,x,y,w,h,0,0,w,h);
    a.tile={source:a.art,key,canvas:tile,method:result.method,empty:result.empty};
    return a.tile;
  }
  function previewTile(a){
    const target=$('mosaic-tile'),c=target.getContext('2d');
    c.clearRect(0,0,target.width,target.height);
    const tile=prepareTile(a),message=$('mosaic-message');
    if(!tile){message.textContent='Upload artwork to preview the crop.';return;}
    const img=tile.canvas,r=Math.min((target.width-12)/img.width,(target.height-12)/img.height);
    c.drawImage(img,(target.width-img.width*r)/2,(target.height-img.height*r)/2,img.width*r,img.height*r);
    const messages={transparent:'Transparent artwork cropped to its visible bounds.',removed:'Detected solid background removed; artwork cropped.',complex:'No uniform background detected. Adjust removal strength or use a transparent PNG.',original:'Original background retained; transparent margins cropped.','no-foreground':'No distinct foreground found; original retained.'};
    message.textContent=messages[tile.method]||'Cropped artwork ready.';
  }
  function designForQuote(side){
    return state[side].layers.map(a=>{
      const tile=prepareTile(a);
      return {placement:a.placement,scale:a.scale,x:a.x,y:a.y,pattern:a.pattern,cols:a.cols,rows:a.rows,
        stagger:a.stagger,removeBackground:a.removeBackground,tolerance:a.tolerance,crop:{...a.crop},
        width:tile.canvas.width,height:tile.canvas.height};
    });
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
    $('invoice-open').disabled=state.front.pending+state.back.pending>0;return q;
  }
  // These image-specific exclusion paths follow the visible openings of the
  // original 900 × 900 flat-lay photographs. The garment remains visible, but
  // its interior lining/neck/waist openings never receive exterior artwork.
  function createPrintMask(original,product,side){
    const mask=document.createElement('canvas');mask.width=W;mask.height=H;
    const m=mask.getContext('2d');m.drawImage(original,0,0,W,H);
    m.save();m.globalCompositeOperation='destination-out';m.fillStyle='#000';
    if(product==='tee'){
      // Keep the ribbed collar and the neck opening clear, rather than leaving
      // partial prints on the narrow neckline binding.
      m.beginPath();m.moveTo(350,70);m.bezierCurveTo(390,80,427,89,450,89);m.bezierCurveTo(480,89,517,80,551,70);
      if(side==='front'){
        m.bezierCurveTo(553,113,532,151,501,174);m.bezierCurveTo(473,194,427,195,399,176);
        m.bezierCurveTo(365,153,347,113,350,70);
      }else{
        m.bezierCurveTo(553,94,510,119,481,124);m.bezierCurveTo(455,129,426,127,403,119);
        m.bezierCurveTo(371,109,347,92,350,70);
      }
      m.closePath();m.fill();
    }
    if(product==='hoodie'&&side==='front'){
      m.beginPath();m.moveTo(329,97);m.bezierCurveTo(329,78,396,67,450,68);
      m.bezierCurveTo(506,68,569,80,570,97);m.bezierCurveTo(568,114,545,143,512,172);
      m.bezierCurveTo(488,193,469,211,451,224);m.bezierCurveTo(432,210,405,185,383,164);
      m.bezierCurveTo(351,136,330,113,329,97);m.closePath();m.fill();
      // The drawstrings sit on top of the garment and are not a flat print surface.
      m.strokeStyle='#000';m.lineCap='round';m.lineWidth=9;
      m.beginPath();m.moveTo(409,205);m.bezierCurveTo(413,260,414,346,413,412);m.stroke();
      m.beginPath();m.moveTo(492,205);m.bezierCurveTo(492,268,491,345,491,413);m.stroke();
    }
    if(product==='underwear'&&side==='front'){
      m.beginPath();m.moveTo(100,153);m.lineTo(801,153);m.lineTo(801,164);
      m.bezierCurveTo(697,174,545,182,450,182);m.bezierCurveTo(352,182,197,176,100,165);m.closePath();m.fill();
    }
    // Rear views have no front-facing collar/hood/waist cavity: their real
    // exterior silhouettes remain intact and alpha excludes the open space.
    m.restore();return mask;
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
      sources[side]={pixels,mask:createPrintMask(scratch,root.dataset.apparel,side),median:Math.max(8,median)};
      if(current===side){paintGarment();draw();}
    };
    image.onerror=()=>{if(current===side)status.textContent='Garment preview could not load.';};
    image.src='/img/products/'+root.dataset.apparel+'-'+side+'.webp'+(root.dataset.apparel==='underwear'&&side==='back'?'?v=rear2':'');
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
    save.disabled=!state[current].layers.length;
  }
  function dimensions(a=active(),side=current) {
    if(!a.art)return null;
    const tile=prepareTile(a).canvas;
    if(a.pattern==='grid'){
      const g=mosaic.geometry(W,H,a.cols,a.rows,a.scale,tile.width,tile.height);
      return {dx:0,dy:0,dw:W,dh:H,freeX:g.tw,freeY:g.th};
    }
    return placementEngine.rectangle(region(a,side),{...a,width:tile.width,height:tile.height},W,H);
  }
  function chooseDefaultPlacement(a,side){
    if(a.pattern==='grid')return false;
    const occupied=state[side].layers.filter(layer=>layer.pattern==='single'&&layer!==a).map(layer=>dimensions(layer,side));
    const tile=prepareTile(a).canvas;
    const choice=placementEngine.bestPlacement(options(side),{placement:a.placement,scale:a.scale,x:a.x,y:a.y,width:tile.width,height:tile.height},occupied,W,H);
    Object.assign(a,{placement:choice.placement,scale:choice.scale,x:choice.x,y:choice.y});
    return choice.overlap>1e-8;
  }
  function drawLayer(a,target=ctx){
    const tile=prepareTile(a).canvas;
    if(a.pattern==='grid'){
      mosaic.tiles(W,H,a.cols,a.rows,a.scale,tile.width,tile.height,a.x,a.y,a.stagger).forEach(t=>target.drawImage(tile,t.x,t.y,t.iw,t.ih));
    }else{
      const [x,y,w,h]=region(a,current),{dx,dy,dw,dh}=dimensions(a,current);
      target.save();target.beginPath();target.rect(x*W,y*H,w*W,h*H);target.clip();
      target.drawImage(tile,dx,dy,dw,dh);target.restore();
    }
  }
  function draw() {
    const a=active(),[x,y,w,h]=region(),allOver=a.pattern==='grid',layers=state[current].layers;
    Object.assign(area.style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'});
    ctx.clearRect(0,0,W,H);area.hidden=!!layers.length||allOver;stage.classList.toggle('has-artwork',!!layers.length);
    updateQuote();previewTile(a);
    const source=sources[current];if(!source||!layers.length)return;
    const patterns=layers.filter(layer=>layer.pattern==='grid'),singles=layers.filter(layer=>layer.pattern==='single');
    // Mosaics are always the background. Separate the foreground graphics
    // from the repeat pattern with a narrow transparent/garment-color buffer
    // following the actual cropped alpha outlines, not an opaque rectangle.
    patterns.forEach(layer=>drawLayer(layer));
    if(patterns.length&&singles.length){
      foregroundCtx.clearRect(0,0,W,H);
      singles.forEach(layer=>drawLayer(layer,foregroundCtx));
      ctx.save();ctx.globalCompositeOperation='destination-out';
      ctx.drawImage(foreground,0,0);
      for(const radius of [MOSAIC_BUFFER/2,MOSAIC_BUFFER]){
        for(let n=0;n<8;n++){
          const angle=n*Math.PI/4;
          ctx.drawImage(foreground,Math.round(radius*Math.cos(angle)),Math.round(radius*Math.sin(angle)));
        }
      }
      ctx.restore();ctx.drawImage(foreground,0,0);
    }else singles.forEach(layer=>drawLayer(layer));
    // Do not print openings, garment interior, drawstrings or the exterior.
    ctx.save();ctx.globalCompositeOperation='destination-in';ctx.drawImage(source.mask,0,0,W,H);ctx.restore();
  }
  function sync(){
    const a=active(),side=state[current];
    const allOver=a.pattern==='grid';
    position.replaceChildren(...(allOver?[new Option('Entire garment side','all-over',true,true)]:options(current).map(([v,label])=>new Option(label,v,v===a.placement,v===a.placement))));
    position.disabled=allOver;
    size.value=a.scale;horizontal.value=a.x;vertical.value=a.y;$('scale-output').textContent=a.scale+'%';
    pattern.value=a.pattern;cols.value=a.cols;rows.value=a.rows;$('grid-options').hidden=!allOver;
    $('grid-stagger').value=a.stagger;$('stagger-output').textContent=a.stagger+'%';
    $('grid-remove-background').checked=a.removeBackground;$('grid-tolerance').value=a.tolerance;$('tolerance-output').textContent=a.tolerance;
    $('grid-tolerance').disabled=!a.art||!a.removeBackground;
    $('grid-remove-background').disabled=!a.art;
    cropEdges.forEach(edge=>{const otherEdge={left:'right',right:'left',top:'bottom',bottom:'top'}[edge],el=$('crop-'+edge);el.max=90-a.crop[otherEdge];el.value=a.crop[edge];el.disabled=!a.art;$('crop-'+edge+'-output').textContent=a.crop[edge]+'%';});
    $('crop-reset').disabled=!a.art;
    $('artwork-edit').hidden=!a.art;
    const choices=$('artwork-layer');choices.replaceChildren(...side.layers.map((layer,i)=>new Option((i+1)+'. '+layer.name,i,i===side.selected,i===side.selected)));
    $('artwork-layer-row').hidden=!side.layers.length;
    $('layer-count').textContent=side.layers.length+' / '+MAX_LAYERS;
    $('layer-forward').disabled=adjacentLayer(side,1)<0;
    $('layer-backward').disabled=adjacentLayer(side,-1)<0;
    fileInput.disabled=side.layers.length+side.pending>=MAX_LAYERS;
    $('sample-artwork').disabled=fileInput.disabled;
    $('size-caption').textContent=allOver?'Tile size':'Artwork size';
    $('x-caption').textContent=allOver?'Horizontal pattern offset':'Horizontal position';
    $('y-caption').textContent=allOver?'Vertical pattern offset':'Vertical position';
    status.textContent=side.pending?'Opening '+side.pending+' image(s)…':a.art?a.name+' · '+a.art.naturalWidth+' × '+a.art.naturalHeight:'No artwork selected';
    [size,horizontal,vertical,clear,copy].forEach(el=>el.disabled=!a.art);
    save.disabled=!side.layers.length||!sources[current];
    copy.disabled=!a.art||state[other()].layers.length+state[other()].pending>=MAX_LAYERS;
    copy.textContent='Copy selected to '+other();$('upload-side').textContent='· '+upper(current);
    document.querySelectorAll('[data-side]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.side===current)));
    fileInput.value='';paintGarment();draw();
  }
  function addLayer(side,image,name,file=null){
    const st=state[side],a=fresh(side,st.layers.length);
    a.art=image;a.file=file;a.name=name;const overlap=chooseDefaultPlacement(a,side);st.layers.push(a);st.selected=st.layers.length-1;return overlap;
  }
  function decodeImage(url){
    return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=url;});
  }
  async function read(files){
    const side=current,st=state[side],incoming=Array.from(files||[]);
    if(!incoming.length)return;
    const valid=incoming.filter(file=>['image/png','image/jpeg','image/webp'].includes(file.type)&&file.size<=20_000_000);
    const accepted=valid.slice(0,Math.max(0,MAX_LAYERS-st.layers.length-st.pending));
    if(!accepted.length){status.textContent=valid.length?'This side already has six images. Remove one to add more.':'Choose PNG, JPG or WebP images under 20 MB each.';fileInput.value='';return;}
    st.pending+=accepted.length;if(current===side)sync();
    let failed=0,overlap=false;
    for(const file of accepted){
      const url=URL.createObjectURL(file);
      try{const image=await decodeImage(url);overlap=addLayer(side,image,file.name,file)||overlap;}catch{failed++;}finally{URL.revokeObjectURL(url);st.pending--;}
    }
    if(current===side){
      sync();
      const skipped=incoming.length-accepted.length;
      if(failed||skipped)status.textContent=(accepted.length-failed)+' added. '+(failed+skipped)+' skipped (file type, limit, or unreadable).';
      else if(overlap)status.textContent='No completely open region remained. Adjust artwork position or size to avoid overlap.';
    }else updateQuote();
  }
  async function addSample(){
    const side=current,st=state[side];
    if(st.layers.length+st.pending>=MAX_LAYERS)return;
    st.pending++;sync();
    let success=false,overlap=false;
    try{const image=await decodeImage('/img/blackbeard-still.webp');overlap=addLayer(side,image,'Blackbeard sample design');success=true;}catch{}finally{st.pending--;}
    if(current===side){sync();if(!success)status.textContent='Sample could not be loaded.';else if(overlap)status.textContent='No completely open region remained. Adjust artwork position or size to avoid overlap.';}else updateQuote();
  }
  function adjacentLayer(st,step){
    const i=st.selected,a=st.layers[i];if(!a)return -1;
    for(let j=i+step;j>=0&&j<st.layers.length;j+=step)if(st.layers[j].pattern===a.pattern)return j;
    return -1;
  }
  function moveLayer(step){
    const st=state[current],i=st.selected,j=adjacentLayer(st,step);if(j<0)return;
    [st.layers[i],st.layers[j]]=[st.layers[j],st.layers[i]];st.selected=j;drag=null;sync();
  }
  document.querySelectorAll('[data-side]').forEach(btn=>btn.addEventListener('click',()=>{current=btn.dataset.side;drag=null;sync();}));
  document.querySelectorAll('[data-color]').forEach(btn=>btn.addEventListener('click',()=>{
    color=btn.dataset.color;$('color-name').textContent=palettes[color][0];
    document.querySelectorAll('[data-color]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.color===color)));paintGarment();updateQuote();
  }));
  fileInput.addEventListener('change',()=>read(fileInput.files));
  ['dragenter','dragover'].forEach(event=>zone.addEventListener(event,e=>{e.preventDefault();zone.classList.add('is-dragging');}));
  ['dragleave','drop'].forEach(event=>zone.addEventListener(event,e=>{e.preventDefault();zone.classList.remove('is-dragging');}));
  zone.addEventListener('drop',e=>read(e.dataTransfer.files));
  $('sample-artwork').addEventListener('click',addSample);
  $('artwork-layer').addEventListener('change',()=>{state[current].selected=Number($('artwork-layer').value);drag=null;sync();});
  $('layer-forward').addEventListener('click',()=>moveLayer(1));
  $('layer-backward').addEventListener('click',()=>moveLayer(-1));
  clear.addEventListener('click',()=>{
    const st=state[current];st.layers.splice(st.selected,1);st.selected=Math.max(0,Math.min(st.selected,st.layers.length-1));drag=null;sync();
  });
  copy.addEventListener('click',()=>{
    const a=active(),side=other(),st=state[side];
    if(!a.art||st.layers.length+st.pending>=MAX_LAYERS)return;
    const placement=options(side).some(r=>r[0]===a.placement)?a.placement:options(side)[0][0];
    const layer={...a,crop:{...a.crop},placement};const overlap=chooseDefaultPlacement(layer,side);
    st.layers.push(layer);st.selected=st.layers.length-1;current=side;drag=null;sync();
    if(overlap)status.textContent='No completely open region remained. Adjust artwork position or size to avoid overlap.';
  });
  cropEdges.forEach(edge=>{
    const el=$('crop-'+edge);
    el.addEventListener('input',()=>{$('crop-'+edge+'-output').textContent=el.value+'%';});
    el.addEventListener('change',()=>{const a=active();a.crop[edge]=Number(el.value);a.tile=null;sync();});
  });
  $('crop-reset').addEventListener('click',()=>{const a=active();a.crop=blankCrop();a.tile=null;sync();});
  position.addEventListener('change',()=>{const a=active();a.placement=position.value;a.x=0;a.y=0;sync();});
  pattern.addEventListener('change',()=>{const a=active();a.pattern=pattern.value;a.x=0;a.y=0;const overlap=a.art&&a.pattern==='single'&&chooseDefaultPlacement(a,current);sync();if(overlap)status.textContent='No completely open region remained. Adjust artwork position or size to avoid overlap.';});
  cols.addEventListener('change',()=>{active().cols=Number(cols.value);draw();});
  rows.addEventListener('change',()=>{active().rows=Number(rows.value);draw();});
  $('grid-stagger').addEventListener('input',()=>{active().stagger=Number($('grid-stagger').value);$('stagger-output').textContent=active().stagger+'%';draw();});
  $('grid-remove-background').addEventListener('change',()=>{const a=active();a.removeBackground=$('grid-remove-background').checked;a.tile=null;sync();});
  $('grid-tolerance').addEventListener('input',()=>{$('tolerance-output').textContent=$('grid-tolerance').value;});
  $('grid-tolerance').addEventListener('change',()=>{const a=active();a.tolerance=Number($('grid-tolerance').value);a.tile=null;draw();});
  [size,horizontal,vertical].forEach(el=>el.addEventListener('input',()=>{const a=active();a.scale=Number(size.value);a.x=Number(horizontal.value);a.y=Number(vertical.value);$('scale-output').textContent=a.scale+'%';draw();}));
  canvas.addEventListener('pointerdown',e=>{
    const a=active();if(!a.art)return;const d=dimensions(),b=canvas.getBoundingClientRect();
    const x=(e.clientX-b.left)/b.width*W,y=(e.clientY-b.top)/b.height*H;
    if(a.pattern==='grid'){
      const src=sources[current],p=(Math.floor(y)*W+Math.floor(x))*4+3;
      if(!src||x<0||x>=W||y<0||y>=H||src.pixels.data[p]<16)return;
    }else if(x<d.dx||x>d.dx+d.dw||y<d.dy||y>d.dy+d.dh)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:a.x,startY:a.y,d,b};canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const a=active(),grid=a.pattern==='grid',mult=grid?100:200;
    const bounded=v=>grid?((Math.round(v)+100)%201+201)%201-100:clamp(Math.round(v),-100,100);
    if(drag.d.freeX>0)a.x=bounded(drag.startX+(e.clientX-drag.x)/drag.b.width*W*mult/drag.d.freeX);
    if(drag.d.freeY>0)a.y=bounded(drag.startY+(e.clientY-drag.y)/drag.b.height*H*mult/drag.d.freeY);
    horizontal.value=a.x;vertical.value=a.y;draw();
  });
  ['pointerup','pointercancel','lostpointercapture'].forEach(event=>canvas.addEventListener(event,()=>{drag=null;}));
  save.addEventListener('click',()=>{
    if(!state[current].layers.length||!sources[current])return;
    const result=document.createElement('canvas');result.width=W;result.height=H;const output=result.getContext('2d');
    const background=output.createRadialGradient(W/2,H/2,0,W/2,H/2,W*.72);background.addColorStop(0,'#4b4d50');background.addColorStop(1,'#24272a');output.fillStyle=background;output.fillRect(0,0,W,H);
    output.drawImage(garment,0,0);output.drawImage(canvas,0,0);const name='blackbeard-'+root.dataset.apparel+'-'+current+'-'+color+'-mockup.png';
    result.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');
  });
  const invoiceDialog=$('invoice-dialog');
  let invoiceSnapshot=null;
  const colorLabel=()=>palettes[color][0];
  function artworkLabel(side){
    const layers=state[side].layers;
    if(!layers.length)return 'No print';
    return layers.map((a,i)=>{
      const layout=a.pattern==='grid'?'All-over mosaic '+a.cols+' × '+a.rows+' • '+a.scale+'% tiles • '+a.stagger+'% stagger':options(side).find(r=>r[0]===a.placement)[1]+' • '+a.scale+'%';
      return (i+1)+'. '+a.name+' — '+layout+(a.removeBackground?' • background removal on':'')+(cropEdges.some(e=>a.crop[e])?' • crop '+cropEdges.map(e=>e+' '+a.crop[e]+'%').join(', '):'');
    }).join('; ');
  }
  function detailRow(list,label,value){
    const div=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=label;dd.textContent=value;div.append(dt,dd);list.append(div);
  }
  function invoiceFiles(){
    const originals=[],seen=new Map(),mapping={front:[],back:[]};
    ['front','back'].forEach(side=>state[side].layers.forEach((layer,i)=>{
      if(!layer.file){mapping[side].push({source:'Blackbeard sample design',file:null});return;}
      if(!seen.has(layer.file)){
        const safe=layer.file.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100)||'artwork';
        const filename=side+'-'+(i+1)+'-'+safe;
        seen.set(layer.file,filename);originals.push({file:layer.file,filename});
      }
      mapping[side].push({source:layer.name.replace(/[\x00-\x1f\x7f]/g,'_').slice(0,180)||'Artwork',file:seen.get(layer.file)});
    }));
    return {originals,mapping};
  }
  function buildInvoice(){
    const q=updateQuote();if(!q||state.front.pending+state.back.pending)return false;
    const config=quoteConfig(), details=$('invoice-details');
    invoiceSnapshot={config,q,front:artworkLabel('front'),back:artworkLabel('back'),colorName:colorLabel(),product:pricing.products[config.product].label,files:invoiceFiles(),previews:[]};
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
      mini.width=mini.height=900;const out=mini.getContext('2d');out.fillStyle='#323639';out.fillRect(0,0,900,900);out.drawImage(garment,0,0,900,900);out.drawImage(canvas,0,0,900,900);
      caption.textContent=upper(side);figure.append(mini,caption);previews.append(figure);invoiceSnapshot.previews.push({side,canvas:mini});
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
      'Artwork sources: Front: '+(s.files.mapping.front.map(a=>a.source).join(', ')||'None')+' / Back: '+(s.files.mapping.back.map(a=>a.source).join(', ')||'None'),
      'Original uploads and front/back mockups accompany the submitted request.'].join('\n');
  }
  const invoiceSubmit=$('invoice-submit'),invoiceStatus=$('invoice-status');
  let sendingInvoice=false;
  const initialInvoiceStatus='Your original uploads and both garment mockups will be sent with the request. No payment will be taken.';
  $('invoice-open').addEventListener('click',()=>{
    if(buildInvoice()){invoiceSubmit.disabled=false;invoiceSubmit.textContent='Send invoice request →';invoiceStatus.textContent=initialInvoiceStatus;invoiceDialog.showModal();}
  });
  $('invoice-close').addEventListener('click',()=>{if(!sendingInvoice)invoiceDialog.close();});
  invoiceDialog.addEventListener('cancel',e=>{if(sendingInvoice)e.preventDefault();});
  $('invoice-download').addEventListener('click',()=>{
    if(!invoiceSnapshot)return;const blob=new Blob([quoteText()],{type:'text/plain'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='blackbeard-apparel-quote.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  const invoiceEndpoint='/api/apparel/invoice/';
  const canvasJpeg=c=>new Promise((resolve,reject)=>c.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not create a mockup. Please retry.')),'image/jpeg',.9));
  async function invoiceFetch(path,init){
    let r;
    try { r=await fetch(invoiceEndpoint+path,{...init,credentials:'same-origin'}); }
    catch { throw new Error('Connection lost. Your artwork is still here; please retry.'); }
    let body;try{body=await r.json();}catch{body={};}
    if(!r.ok){const e=new Error(body.error||'Invoice service is unavailable. Your artwork is still here; please retry.');e.status=r.status;throw e;}
    return body;
  }
  async function prepareSubmission(snapshot,name,email){
    const files=[...snapshot.files.originals.map(x=>({blob:x.file,name:x.filename,kind:'original'}))];
    for(const preview of snapshot.previews){
      files.unshift({blob:await canvasJpeg(preview.canvas),name:preview.side+'-mockup.jpg',kind:'mockup'});
    }
    return {name,email,files,session:null,uploaded:new Set(),bytesSent:0};
  }
  async function submitInvoice(snapshot,submission){
    const {files}=submission;
    const totalBytes=files.reduce((sum,f)=>sum+f.blob.size,0);
    if(!submission.session){
      invoiceStatus.textContent='Starting secure invoice request…';
      const session=await invoiceFetch('request?action=start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        name:submission.name,email:submission.email,website:$('invoice-website').value,
        config:snapshot.config,mapping:snapshot.files.mapping,
        files:files.map(f=>({name:f.name,type:f.blob.type,size:f.blob.size,kind:f.kind}))
      })});
      if(!session.token||!session.id||!Number.isInteger(session.chunkBytes)||session.chunkBytes<1)throw Error('Unable to open the invoice upload session.');
      submission.session=session;
    }
    const session=submission.session,headers={Authorization:'Bearer '+session.token};
    const tasks=[];
    files.forEach((f,i)=>{
      const count=Math.ceil(f.blob.size/session.chunkBytes);
      for(let part=0;part<count;part++){
        const key=i+':'+part;
        if(!submission.uploaded.has(key)){
          const chunk=f.blob.slice(part*session.chunkBytes,Math.min(f.blob.size,(part+1)*session.chunkBytes));
          tasks.push({i,part,key,chunk});
        }
      }
    });
    let next=0,failed=null;
    const progress=()=>{invoiceStatus.textContent='Uploading original artwork and mockups… '+Math.min(100,Math.round(submission.bytesSent/totalBytes*100))+'%';};
    progress();
    // A few parallel requests keep multi-image submissions responsive while
    // staying below Netlify's per-request binary size limit.
    async function worker(){
      while(!failed&&next<tasks.length){
        const t=tasks[next++];
        try{
          await invoiceFetch('upload?file='+t.i+'&part='+t.part,{method:'POST',headers:{...headers,'Content-Type':'application/octet-stream'},body:t.chunk});
          submission.uploaded.add(t.key);submission.bytesSent+=t.chunk.size;progress();
        }catch(e){failed=e;}
      }
    }
    await Promise.all(Array.from({length:Math.min(3,tasks.length)},worker));
    if(failed)throw failed;
    invoiceStatus.textContent='Sending invoice request and attachments…';
    const result=await invoiceFetch('request?action=send',{method:'POST',headers});
    if(!result.ok||!result.id)throw Error('Email delivery could not be confirmed. Please retry.');
    return result;
  }
  $('invoice-form').addEventListener('submit',async e=>{
    e.preventDefault();
    if(!invoiceSnapshot||sendingInvoice||invoiceSnapshot.sent)return;
    if(!$('invoice-form').reportValidity())return;
    sendingInvoice=true;invoiceSubmit.disabled=true;$('invoice-close').disabled=true;invoiceSubmit.textContent='Sending…';
    $('invoice-name').disabled=$('invoice-email').disabled=true;
    const snapshot=invoiceSnapshot,name=$('invoice-name').value.trim(),email=$('invoice-email').value.trim();
    try{
      if(!snapshot.submission||snapshot.submission.name!==name||snapshot.submission.email!==email){
        snapshot.submission=await prepareSubmission(snapshot,name,email);
      }
      const result=await submitInvoice(snapshot,snapshot.submission);
      snapshot.sent=true;invoiceSubmit.textContent='Request sent ✓';
      invoiceStatus.textContent='Invoice request sent. Reference '+result.id.slice(0,8)+'. Artwork and mockups were included'+(result.linked?' (large originals included as secure download links)':' as attachments')+'. No payment was taken.';
    }catch(err){
      if(err.status===401&&snapshot.submission){snapshot.submission.session=null;snapshot.submission.uploaded.clear();snapshot.submission.bytesSent=0;}
      invoiceStatus.textContent=err.message||'Unable to send the request. Your design is still on this page.';
      invoiceSubmit.textContent='Retry invoice request →';invoiceSubmit.disabled=false;
    }finally{
      sendingInvoice=false;$('invoice-close').disabled=false;
      $('invoice-name').disabled=$('invoice-email').disabled=false;
    }
  });
  $('garment-quantity').addEventListener('input',updateQuote);
  $('garment-size').addEventListener('change',updateQuote);
  sync();garmentImage('front');garmentImage('back');
})();
