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
  const pricing=window.BlackbeardPricing, mosaic=window.BlackbeardMosaic, portrait=window.BlackbeardPortrait, placementEngine=window.BlackbeardPlacement, textArt=window.BlackbeardTextArt, layouts=pricing.layouts;
  const options=side=>layouts[root.dataset.apparel][side];
  const fresh=(side,index=0)=>({kind:'image',art:null,file:null,name:'',placement:options(side)[index%options(side).length][0],scale:75,x:0,y:0,phaseX:0,phaseY:0,pattern:'single',cols:6,rows:10,waveIntensity:0,horizontalZigzag:0,verticalZigzag:0,removeBackground:false,backgroundMode:'face',tolerance:24,feather:3,crop:blankCrop(),portrait:null,tile:null});
  const freshSide=side=>({layers:[],selected:0,draft:fresh(side),pending:0,textDraft:{value:'',font:'sans',color:'white'},newText:false});
  const state={front:freshSide('front'),back:freshSide('back')};
  let current='front',color='black',drag=null;
  const sources={};
  const active=(side=current)=>state[side].layers[state[side].selected]||state[side].draft, other=()=>current==='front'?'back':'front';
  const upper=s=>s.charAt(0).toUpperCase()+s.slice(1);
  const region=(a=active(),side=current)=>options(side).find(item=>item[0]===a.placement)[2];
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

  const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
  const portraitEnabled=a=>a.kind!=='text'&&a.art&&a.removeBackground&&a.backgroundMode!=='solid';
  const cropKey=a=>cropEdges.map(edge=>a.crop[edge]).join('-');
  const portraitPending=a=>portraitEnabled(a)&&a.portrait?.key===cropKey(a)&&a.portrait.status==='loading';
  const pendingPortraits=side=>state[side].layers.some(portraitPending);
  function cropSource(a,limit=1400){
    const nw=a.art.naturalWidth,nh=a.art.naturalHeight;
    const sx=Math.min(nw-1,Math.floor(nw*a.crop.left/100)),sy=Math.min(nh-1,Math.floor(nh*a.crop.top/100));
    const sw=Math.max(1,Math.ceil(nw*(100-a.crop.right)/100)-sx),sh=Math.max(1,Math.ceil(nh*(100-a.crop.bottom)/100)-sy);
    const source=document.createElement('canvas'),factor=Math.min(1,limit/Math.max(sw,sh));
    source.width=Math.max(1,Math.round(sw*factor));source.height=Math.max(1,Math.round(sh*factor));
    source.getContext('2d',{willReadFrequently:true}).drawImage(a.art,sx,sy,sw,sh,0,0,source.width,source.height);
    return source;
  }
  function startPortrait(a){
    if(!portraitEnabled(a))return;
    const key=cropKey(a);
    if(a.portrait?.key===key&&['ready','loading'].includes(a.portrait.status))return;
    const request={key,status:'loading',mask:null};
    a.portrait=request;a.tile=null;
    // Avoid recomputing the neural mask on print scaling, mosaic layout,
    // placement, mode changes, or edge cleanup. Crop changes request a new mask.
    const source=cropSource(a,512);
    let timeout;
    Promise.race([
      Promise.resolve().then(()=>portrait.analyze(source)),
      new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Portrait loading timed out')),60000);})
    ]).then(mask=>{request.status='ready';request.mask=mask;},()=>{request.status='error';}).finally(()=>{
      clearTimeout(timeout);
      if(a.portrait!==request)return;
      a.tile=null;
      if(state.front.layers.includes(a)||state.back.layers.includes(a))draw();
    });
  }
  function prepareTile(a){
    if(!a.art)return null;
    if(a.kind==='text')return {source:a.art,canvas:a.art,method:'text',empty:false};
    const portraitState=portraitEnabled(a)&&a.portrait?.key===cropKey(a)?a.portrait:null;
    const key=[a.removeBackground,a.backgroundMode,a.tolerance,a.feather,cropKey(a),portraitState?.status].join('-');
    if(a.tile&&a.tile.source===a.art&&a.tile.key===key)return a.tile;
    const source=cropSource(a),c=source.getContext('2d',{willReadFrequently:true});
    const input=c.getImageData(0,0,source.width,source.height);
    let pixels=input.data,method;
    if(portraitEnabled(a)){
      if(portraitState?.status==='ready'){
        const mask=portrait.createAlpha(portraitState.mask,a.backgroundMode,a.tolerance);
        if(mask){pixels=portrait.applyAlpha(input.data,source.width,source.height,mask);method=a.backgroundMode==='person'?'portrait-person':'portrait-face';}
        else method='portrait-no-face';
      }else method=portraitState?.status==='error'?'portrait-error':'portrait-loading';
    }
    let result=mosaic.preparePixels(pixels,source.width,source.height,{remove:a.removeBackground&&a.backgroundMode==='solid',tolerance:a.tolerance});
    if(method&&result.empty){
      result=mosaic.preparePixels(input.data,source.width,source.height,{remove:false});method='portrait-no-face';
    }
    input.data.set(portrait.featherCrop(result.data,source.width,source.height,a.crop,a.feather));c.putImageData(input,0,0);
    const [x,y,w,h]=result.bounds,tile=document.createElement('canvas');
    tile.width=w;tile.height=h;tile.getContext('2d').drawImage(source,x,y,w,h,0,0,w,h);
    a.tile={source:a.art,key,canvas:tile,method:method||result.method,empty:result.empty};
    return a.tile;
  }
  function previewTile(a){
    const target=$('mosaic-tile'),c=target.getContext('2d');
    c.clearRect(0,0,target.width,target.height);
    const tile=prepareTile(a),message=$('mosaic-message');
    if(!tile){message.textContent='Upload artwork to preview the crop.';return;}
    const img=tile.canvas,r=Math.min((target.width-12)/img.width,(target.height-12)/img.height);
    c.drawImage(img,(target.width-img.width*r)/2,(target.height-img.height*r)/2,img.width*r,img.height*r);
    const messages={'portrait-loading':'Analyzing portrait… First use downloads the local AI model.','portrait-face':'Face and hair isolated; background and body removed.','portrait-person':'Face and connected person isolated.','portrait-no-face':'No confident face found; original retained. Crop closer or choose Solid color.','portrait-error':'Portrait removal unavailable; original retained. Turn removal off and back on to retry.',transparent:'Transparent artwork cropped to its visible bounds.',removed:'Detected solid background removed; artwork cropped.',complex:'No uniform background detected. Adjust removal strength or use a transparent PNG.',original:'Original background retained; transparent margins cropped.','no-foreground':'No distinct foreground found; original retained.'};
    message.textContent=messages[tile.method]||'Cropped artwork ready.';
  }
  function designForQuote(side){
    return state[side].layers.map(a=>{
      const tile=prepareTile(a);
      return {kind:a.kind,placement:a.placement,scale:a.scale,x:a.x,y:a.y,pattern:a.pattern,cols:a.cols,rows:a.rows,
        ...(a.pattern==='grid'?{waveform:'sine',waveCycles:1,waveIntensity:a.waveIntensity,horizontalZigzag:a.horizontalZigzag,verticalZigzag:a.verticalZigzag,zigzagPattern:'alternating-adjacent-motifs',phaseX:a.phaseX,phaseY:a.phaseY}:{}),
        ...(a.kind==='text'?{text:{...a.text,fontFamily:textArt.FONTS[a.text.font].family,ink:textArt.COLORS[a.text.color][1]}}:{}),
        removeBackground:a.removeBackground,backgroundMode:a.backgroundMode,backgroundRemovalMethod:tile.method,tolerance:a.tolerance,feather:a.feather,crop:{...a.crop},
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
    $('invoice-open').disabled=state.front.pending+state.back.pending>0||pendingPortraits('front')||pendingPortraits('back')||!sources.front||!sources.back;
    const bytes=invoiceFiles().originals.reduce((sum,entry)=>sum+entry.file.size,0);
    $('attachment-footprint').textContent='Original uploads: '+(bytes/1_000_000).toFixed(2)+' MB of 10 MB total (including both mockups).';
    return q;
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
      updateQuote();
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
      mosaic.tiles(W,H,a.cols,a.rows,a.scale,tile.width,tile.height,a.horizontalZigzag,a.verticalZigzag,a.waveIntensity,a.phaseX,a.phaseY).forEach(t=>target.drawImage(tile,t.x,t.y,t.iw,t.ih));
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
    updateQuote();previewTile(a);save.disabled=!layers.length||!sources[current]||pendingPortraits(current);copy.disabled=!a.art||portraitPending(a)||state[other()].layers.length+state[other()].pending>=MAX_LAYERS;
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
    size.value=a.scale;horizontal.min=vertical.min=allOver?0:-100;horizontal.value=allOver?a.horizontalZigzag:a.x;vertical.value=allOver?a.verticalZigzag:a.y;$('scale-output').textContent=a.scale+'%';
    pattern.value=a.pattern;cols.value=a.cols;rows.value=a.rows;$('grid-options').hidden=!allOver;
    $('grid-wave').value=a.waveIntensity;$('wave-output').textContent=a.waveIntensity+'%';
    $('grid-remove-background').checked=a.removeBackground;$('grid-tolerance').value=a.tolerance;$('tolerance-output').textContent=a.tolerance;
    $('background-mode').value=a.backgroundMode;$('background-mode').disabled=!a.art||!a.removeBackground;
    $('background-options').hidden=!a.removeBackground;
    $('removal-strength-label').textContent=a.backgroundMode==='solid'?'Removal strength':'Edge cleanup';
    $('grid-tolerance').disabled=!a.art||!a.removeBackground;
    $('grid-remove-background').disabled=!a.art;
    cropEdges.forEach(edge=>{const otherEdge={left:'right',right:'left',top:'bottom',bottom:'top'}[edge],el=$('crop-'+edge);el.max=90-a.crop[otherEdge];el.value=a.crop[edge];el.disabled=!a.art;$('crop-'+edge+'-output').textContent=a.crop[edge]+'%';});
    $('crop-reset').disabled=!a.art;
    $('crop-feather').disabled=!a.art;$('crop-feather').value=a.feather;$('crop-feather-output').textContent=a.feather+'%';
    $('artwork-edit').hidden=!a.art||a.kind==='text';
    syncTextEditor();
    const choices=$('artwork-layer');choices.replaceChildren(...side.layers.map((layer,i)=>new Option((i+1)+'. '+layer.name,i,i===side.selected,i===side.selected)));
    $('artwork-layer-row').hidden=!side.layers.length;
    $('layer-count').textContent=side.layers.length+' / '+MAX_LAYERS;
    $('layer-forward').disabled=adjacentLayer(side,1)<0;
    $('layer-backward').disabled=adjacentLayer(side,-1)<0;
    fileInput.disabled=side.layers.length+side.pending>=MAX_LAYERS;
    $('sample-artwork').disabled=fileInput.disabled;
    $('size-caption').textContent=allOver?'Tile size':'Artwork size';
    $('x-caption').textContent=allOver?'Horizontal zigzag intensity':'Horizontal position';
    $('y-caption').textContent=allOver?'Vertical zigzag intensity':'Vertical position';
    $('x-output').textContent=horizontal.value+'%';$('y-output').textContent=vertical.value+'%';
    $('wave-help').hidden=!allOver;
    $('wave-reset').disabled=!a.art;
    status.textContent=side.pending?'Opening '+side.pending+' image(s)…':a.art?layerStatus(a):'No artwork selected';
    [size,horizontal,vertical,clear,copy].forEach(el=>el.disabled=!a.art);
    save.disabled=!side.layers.length||!sources[current];
    copy.disabled=!a.art||state[other()].layers.length+state[other()].pending>=MAX_LAYERS;
    copy.textContent='Copy selected to '+other();$('upload-side').textContent='· '+upper(current);
    document.querySelectorAll('[data-side]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.side===current)));
    fileInput.value='';paintGarment();draw();
  }

  const textInput=$('custom-text'),textFont=$('text-typeface'),textButton=$('add-text'),textStatus=$('text-status');
  const textColors=Array.from(document.querySelectorAll('[data-text-color]'));
  let textFontsReady=false,textFontsFailed=false;
  function editingText(){const st=state[current],a=active();return a.kind==='text'&&!st.newText;}
  const textValues=()=>editingText()?active().text:state[current].textDraft;
  function layerStatus(a){return a.kind==='text'?a.name+' · '+textArt.FONTS[a.text.font].label+' · '+textArt.COLORS[a.text.color][0]:a.name+' · '+a.art.naturalWidth+' × '+a.art.naturalHeight;}
  function syncTextEditor(){
    const st=state[current],values=textValues(),editing=editingText(),full=st.layers.length+st.pending>=MAX_LAYERS;
    textInput.value=values.value;textFont.value=values.font;
    $('text-color-name').textContent=textArt.COLORS[values.color][0];
    textColors.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.textColor===values.color)));
    textButton.textContent=editing?'New text layer':'Add text to '+current;
    textButton.disabled=!textFontsReady||full||(!editing&&!values.value.trim());
    textStatus.textContent=!textFontsReady?'Loading typefaces…':textFontsFailed?'Some typefaces could not load; device fonts will be used.':editing?'Editing selected text on '+current+'. Changes appear live.':full?'Six-layer limit reached. Remove a layer to add text.':'Add text as an editable artwork layer on the '+current+'.';
  }
  function setTextImage(a,data){
    const normalized=textArt.normalize(data),image=textArt.render(()=>document.createElement('canvas'),normalized);
    a.text=normalized;a.art=image;a.tile=null;a.name=textArt.label(normalized);
  }
  function updateSelectedText(nextColor){
    const st=state[current],a=active(),values=textValues();
    const data={value:textInput.value,font:textFont.value,color:typeof nextColor==='string'?nextColor:values.color};
    if(!editingText()){
      st.textDraft={...data};textButton.disabled=!textFontsReady||st.layers.length+st.pending>=MAX_LAYERS||!data.value.trim();return true;
    }
    try{
      setTextImage(a,data);
      const choice=$('artwork-layer').options[st.selected];if(choice)choice.textContent=(st.selected+1)+'. '+a.name;
      status.textContent=layerStatus(a);textStatus.textContent='Editing selected text on '+current+'. Changes appear live.';
      draw();return true;
    }catch(err){textStatus.textContent=err.message+' Previous text is retained.';return false;}
  }
  textInput.addEventListener('input',updateSelectedText);
  textFont.addEventListener('change',updateSelectedText);
  textColors.forEach(btn=>btn.addEventListener('click',()=>{
    const selected=btn.dataset.textColor;
    // Preserve the prior valid layer when the temporary input is blank.
    if(editingText()&&!textInput.value.trim()){textStatus.textContent='Enter text before changing the ink color.';return;}
    if(!updateSelectedText(selected))return;
    $('text-color-name').textContent=textArt.COLORS[selected][0];
    textColors.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.textColor===selected)));
  }));
  textButton.addEventListener('click',()=>{
    const side=current,st=state[side];if(!textFontsReady||st.layers.length+st.pending>=MAX_LAYERS)return;
    if(editingText()){
      st.newText=true;st.textDraft={value:'',font:active().text.font,color:active().text.color};syncTextEditor();textInput.focus();return;
    }
    const a=fresh(side,st.layers.length);a.kind='text';a.feather=0;
    try{
      setTextImage(a,{value:textInput.value,font:textFont.value,color:st.textDraft.color});
      const overlap=chooseDefaultPlacement(a,side);st.layers.push(a);st.selected=st.layers.length-1;st.newText=false;st.textDraft={value:'',font:a.text.font,color:a.text.color};drag=null;sync();
      if(overlap)status.textContent='No completely open region remained. Adjust text position or size to avoid overlap.';
    }catch(err){textStatus.textContent=err.message;}
  });
  $('wave-reset').addEventListener('click',()=>{const a=active();if(!a.art||a.pattern!=='grid')return;a.horizontalZigzag=a.verticalZigzag=a.waveIntensity=a.phaseX=a.phaseY=0;sync();});

  function addLayer(side,image,name,file=null){
    const st=state[side],a=fresh(side,st.layers.length);
    a.art=image;a.file=file;a.name=name;const overlap=chooseDefaultPlacement(a,side);st.layers.push(a);st.selected=st.layers.length-1;st.newText=false;return overlap;
  }
  function decodeImage(url){
    return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=url;});
  }
  async function read(files){
    const side=current,st=state[side],incoming=Array.from(files||[]);
    if(!incoming.length)return;
    const valid=incoming.filter(file=>['image/png','image/jpeg','image/webp'].includes(file.type)&&file.size<=10_000_000);
    const accepted=valid.slice(0,Math.max(0,MAX_LAYERS-st.layers.length-st.pending));
    if(!accepted.length){status.textContent=valid.length?'This side already has six artwork layers. Remove one to add more.':'Choose PNG, JPG or WebP images under 10 MB.';fileInput.value='';return;}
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
  $('artwork-layer').addEventListener('change',()=>{state[current].selected=Number($('artwork-layer').value);state[current].newText=false;drag=null;sync();});
  $('layer-forward').addEventListener('click',()=>moveLayer(1));
  $('layer-backward').addEventListener('click',()=>moveLayer(-1));
  clear.addEventListener('click',()=>{
    const st=state[current];st.layers.splice(st.selected,1);st.selected=Math.max(0,Math.min(st.selected,st.layers.length-1));st.newText=false;drag=null;sync();
  });
  copy.addEventListener('click',()=>{
    const a=active(),side=other(),st=state[side];
    if(!a.art||st.layers.length+st.pending>=MAX_LAYERS)return;
    const placement=options(side).some(r=>r[0]===a.placement)?a.placement:options(side)[0][0];
    const layer={...a,crop:{...a.crop},...(a.kind==='text'?{text:{...a.text}}:{}),placement};const overlap=chooseDefaultPlacement(layer,side);
    st.layers.push(layer);st.selected=st.layers.length-1;st.newText=false;current=side;drag=null;sync();
    if(overlap)status.textContent='No completely open region remained. Adjust artwork position or size to avoid overlap.';
  });
  cropEdges.forEach(edge=>{
    const el=$('crop-'+edge);
    el.addEventListener('input',()=>{$('crop-'+edge+'-output').textContent=el.value+'%';});
    el.addEventListener('change',()=>{const a=active();a.crop[edge]=Number(el.value);a.tile=null;startPortrait(a);sync();});
  });
  $('crop-feather').addEventListener('input',()=>{$('crop-feather-output').textContent=$('crop-feather').value+'%';});
  $('crop-feather').addEventListener('change',()=>{const a=active();a.feather=Number($('crop-feather').value);a.tile=null;draw();});
  $('crop-reset').addEventListener('click',()=>{const a=active();a.crop=blankCrop();a.tile=null;startPortrait(a);sync();});
  position.addEventListener('change',()=>{const a=active();a.placement=position.value;a.x=0;a.y=0;sync();});
  pattern.addEventListener('change',()=>{const a=active();a.pattern=pattern.value;a.x=0;a.y=0;a.horizontalZigzag=a.verticalZigzag=a.waveIntensity=a.phaseX=a.phaseY=0;const overlap=a.art&&a.pattern==='single'&&chooseDefaultPlacement(a,current);sync();if(overlap)status.textContent='No completely open region remained. Adjust artwork position or size to avoid overlap.';});
  cols.addEventListener('change',()=>{active().cols=Number(cols.value);draw();});
  rows.addEventListener('change',()=>{active().rows=Number(rows.value);draw();});
  $('grid-wave').addEventListener('input',()=>{active().waveIntensity=Number($('grid-wave').value);$('wave-output').textContent=active().waveIntensity+'%';draw();});
  $('grid-remove-background').addEventListener('change',()=>{const a=active();a.removeBackground=$('grid-remove-background').checked;a.tile=null;startPortrait(a);sync();});
  $('background-mode').addEventListener('change',()=>{const a=active();a.backgroundMode=$('background-mode').value;a.tile=null;startPortrait(a);sync();});
  $('grid-tolerance').addEventListener('input',()=>{$('tolerance-output').textContent=$('grid-tolerance').value;});
  $('grid-tolerance').addEventListener('change',()=>{const a=active();a.tolerance=Number($('grid-tolerance').value);a.tile=null;draw();});
  [size,horizontal,vertical].forEach(el=>el.addEventListener('input',()=>{const a=active();a.scale=Number(size.value);if(a.pattern==='grid'){a.horizontalZigzag=Number(horizontal.value);a.verticalZigzag=Number(vertical.value);}else{a.x=Number(horizontal.value);a.y=Number(vertical.value);}$('scale-output').textContent=a.scale+'%';$('x-output').textContent=horizontal.value+'%';$('y-output').textContent=vertical.value+'%';draw();}));
  canvas.addEventListener('pointerdown',e=>{
    const a=active();if(!a.art)return;const d=dimensions(),b=canvas.getBoundingClientRect();
    const x=(e.clientX-b.left)/b.width*W,y=(e.clientY-b.top)/b.height*H;
    if(a.pattern==='grid'){
      const src=sources[current],p=(Math.floor(y)*W+Math.floor(x))*4+3;
      if(!src||x<0||x>=W||y<0||y>=H||src.pixels.data[p]<16)return;
    }else if(x<d.dx||x>d.dx+d.dw||y<d.dy||y>d.dy+d.dh)return;
    const grid=a.pattern==='grid';drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:grid?a.phaseX:a.x,startY:grid?a.phaseY:a.y,d,b};canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const a=active(),grid=a.pattern==='grid',mult=grid?100:200;
    const bounded=v=>clamp(Math.round(v),-100,100);
    const xKey=grid?'phaseX':'x',yKey=grid?'phaseY':'y';
    if(drag.d.freeX>0)a[xKey]=bounded(drag.startX+(e.clientX-drag.x)/drag.b.width*W*mult/drag.d.freeX);
    if(drag.d.freeY>0)a[yKey]=bounded(drag.startY+(e.clientY-drag.y)/drag.b.height*H*mult/drag.d.freeY);
    if(!grid){horizontal.value=a.x;vertical.value=a.y;$('x-output').textContent=a.x+'%';$('y-output').textContent=a.y+'%';}draw();
  });
  ['pointerup','pointercancel','lostpointercapture'].forEach(event=>canvas.addEventListener(event,()=>{drag=null;}));
  save.addEventListener('click',()=>{
    if(!state[current].layers.length||!sources[current]||pendingPortraits(current))return;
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
      const layout=a.pattern==='grid'?'All-over mosaic '+a.cols+' × '+a.rows+' • '+a.scale+'% tiles • '+a.waveIntensity+'% wave • zigzag H '+a.horizontalZigzag+'%, V '+a.verticalZigzag+'%':options(side).find(r=>r[0]===a.placement)[1]+' • '+a.scale+'%';
      return (i+1)+'. '+(a.kind==='text'?a.name+' ('+textArt.FONTS[a.text.font].label+', '+textArt.COLORS[a.text.color][0]+')':a.name)+' — '+layout+(a.removeBackground?' • background removal on':'')+(cropEdges.some(e=>a.crop[e])?' • crop '+cropEdges.map(e=>e+' '+a.crop[e]+'%').join(', '):'');
    }).join('; ');
  }
  function detailRow(list,label,value){
    const div=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=label;dd.textContent=value;div.append(dt,dd);list.append(div);
  }
  function invoiceFiles(){
    const originals=[],texts=[],seen=new Map(),mapping={front:[],back:[]};
    ['front','back'].forEach(side=>state[side].layers.forEach((layer,i)=>{
      if(layer.kind==='text'){
        const filename=side+'-'+(i+1)+'-text.png';
        texts.push({canvas:layer.art,filename});
        mapping[side].push({source:layer.name,file:filename,text:{...layer.text}});
        return;
      }
      if(!layer.file){mapping[side].push({source:'Blackbeard sample design',file:null});return;}
      if(!seen.has(layer.file)){
        const suffix=layer.file.type==='image/png'?'.png':layer.file.type==='image/webp'?'.webp':'.jpg';
        let safe=layer.file.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100)||'artwork';
        if(!(layer.file.type==='image/jpeg'?/\.jpe?g$/i.test(safe):safe.toLowerCase().endsWith(suffix)))safe=safe.replace(/\.[^.]+$/,'')+suffix;
        const filename=side+'-'+(i+1)+'-'+safe;
        seen.set(layer.file,filename);originals.push({file:layer.file,filename});
      }
      mapping[side].push({source:layer.name.replace(/[\x00-\x1f\x7f]/g,'_').slice(0,180)||'Artwork',file:seen.get(layer.file)});
    }));
    return {originals,texts,mapping};
  }
  function buildInvoice(){
    const q=updateQuote();if(!q||state.front.pending+state.back.pending||pendingPortraits('front')||pendingPortraits('back')||!sources.front||!sources.back)return false;
    const config=quoteConfig(), details=$('invoice-details');
    invoiceSnapshot={config,q,front:artworkLabel('front'),back:artworkLabel('back'),colorName:colorLabel(),product:pricing.products[config.product].label,files:invoiceFiles(),previews:[],reference:typeof window.crypto?.randomUUID==='function'?window.crypto.randomUUID():'BB-'+Date.now()+'-'+Math.random().toString(36).slice(2)};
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
      'Original uploads, printable text artwork and front/back mockups accompany the submitted request.'].join('\n');
  }
  const invoiceSubmit=$('invoice-submit'),invoiceStatus=$('invoice-status');
  let sendingInvoice=false;
  const initialInvoiceStatus='Your original uploads, text artwork and both garment mockups will be sent to Blackbeard. The combined attachment limit is 10 MB. No payment will be taken.';
  $('invoice-open').addEventListener('click',()=>{
    if(buildInvoice()){const ready=!!mail?.configured();invoiceSubmit.disabled=!ready;invoiceSubmit.textContent='Send invoice request →';invoiceStatus.textContent=ready?initialInvoiceStatus:'Invoice delivery is temporarily unavailable. Please contact Blackbeard Graphics.';invoiceDialog.showModal();}
  });
  $('invoice-close').addEventListener('click',()=>{if(!sendingInvoice)invoiceDialog.close();});
  invoiceDialog.addEventListener('cancel',e=>{if(sendingInvoice)e.preventDefault();});
  $('invoice-download').addEventListener('click',()=>{
    if(!invoiceSnapshot)return;const blob=new Blob([quoteText()],{type:'text/plain'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='blackbeard-apparel-quote.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  const mail=window.BlackbeardInvoiceMail;
  const canvasJpeg=c=>new Promise((resolve,reject)=>c.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not create a mockup. Please retry.')),'image/jpeg',.86));
  const canvasPng=c=>new Promise((resolve,reject)=>c.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not prepare the text artwork. Please retry.')),'image/png'));
  function restoreInvoiceControls(){
    sendingInvoice=false;invoiceSubmit.disabled=false;$('invoice-close').disabled=false;
    $('invoice-name').disabled=$('invoice-email').disabled=false;
    invoiceSubmit.textContent='Send invoice request →';
  }
  $('invoice-form').addEventListener('submit',async e=>{
    e.preventDefault();
    if(!invoiceSnapshot||sendingInvoice)return;
    if(!$('invoice-form').reportValidity())return;
    const s=invoiceSnapshot,name=$('invoice-name').value.trim(),email=$('invoice-email').value.trim(),honey=$('invoice-website').value;
    sendingInvoice=true;invoiceSubmit.disabled=true;$('invoice-close').disabled=true;invoiceSubmit.textContent='Preparing attachments…';
    $('invoice-name').disabled=$('invoice-email').disabled=true;
    try{
      const files=s.files.originals.map(x=>({blob:x.file,name:x.filename,kind:'original'}));
      for(const text of s.files.texts)files.push({blob:await canvasPng(text.canvas),name:text.filename,kind:'original'});
      // Both sides are required, including a blank side; original files are never resized.
      for(const preview of s.previews)files.unshift({blob:await canvasJpeg(preview.canvas),name:preview.side+'-mockup.jpg',kind:'mockup'});
      invoiceStatus.textContent='Sending your quote, artwork files and both mockups…';
      invoiceSubmit.textContent='Sending…';
      await mail.send({
        name,email,honey,product:s.product,reference:s.reference,quote:quoteText(),files,
        settings:{config:s.config,artworkFiles:s.files.mapping,quote:s.q}
      });
      restoreInvoiceControls();
      invoiceSubmit.disabled=true;
      invoiceSubmit.textContent='Request sent';
      invoiceStatus.textContent='Your invoice request and '+files.length+' image attachments were accepted by Google Mail. Thank you! Reference: '+s.reference+'.';
    }catch(err){
      invoiceStatus.textContent=err.message||'Unable to send the request. Your design is still on this page.';
      restoreInvoiceControls();
    }
  });
  $('garment-quantity').addEventListener('input',updateQuote);
  $('garment-size').addEventListener('change',updateQuote);
  sync();garmentImage('front');garmentImage('back');
  // Load local fonts before creating text artwork, so even the first preview is accurate.
  const fontLoads=document.fonts?Object.keys(textArt.FONTS).map(font=>document.fonts.load(textArt.fontCSS(font))):[];
  Promise.allSettled(fontLoads).then(results=>{textFontsFailed=!document.fonts||results.some(r=>r.status!=='fulfilled'||!r.value.length);textFontsReady=true;syncTextEditor();});
})();

