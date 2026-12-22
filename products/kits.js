/* Carbon fiber configurator. Aligned atlas regions are composited onto the same
   factory vehicle for every independent component choice. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.BlackbeardKits = api; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => api.init(document)); else api.init(document); }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const VEHICLES = Object.freeze({corvette:'2005 Chevrolet Corvette C6',charger:'2020 Dodge Charger',viper:'1996 Dodge Viper RT/10'});
  const STYLES = Object.freeze({sleek:'Sleek smooth',aggressive:'Aggressive rugged',race:'Grand Prix race spec'});
  const PARTS = Object.freeze([{id:'hood',label:'Hood',view:'front'},{id:'front',label:'Front bumper',view:'front'},{id:'skirts',label:'Side skirts',view:'front'},{id:'rear',label:'Rear bumper',view:'rear'}].map(Object.freeze));
  const SIZE=512, STYLE_INDEX={sleek:0,aggressive:1,race:2};
  /* Coordinates are measured in each 512px aligned reference tile. Masks include
     the entire replacement part and a small margin at the outer silhouette.
     The feathered boundaries retain the stock body, lamps, wheels and roof. */
  const MASKS={
    corvette:{
      front:{
        hood:[[24,243],[82,203],[188,201],[266,197],[367,205],[380,220],[315,245],[278,267],[225,291],[164,304],[75,306],[32,289]],
        front:[[9,278],[36,286],[81,302],[160,311],[222,307],[294,295],[328,278],[335,303],[318,365],[333,399],[5,421]],
        skirts:[[377,300],[456,275],[467,288],[466,331],[379,373],[374,356]]
      },
      rear:{
        rear:[[8,236],[40,219],[141,240],[270,237],[304,248],[330,275],[333,332],[340,379],[3,402]],
        skirts:[[375,310],[451,285],[466,292],[465,325],[379,367],[375,350]]
      }
    },
    charger:{
      front:{
        hood:[[27,238],[83,204],[163,188],[270,187],[358,198],[369,213],[320,242],[284,256],[210,268],[90,265],[35,252]],
        front:[[5,254],[40,253],[106,270],[208,276],[279,266],[315,249],[340,271],[325,323],[335,397],[4,421]],
        skirts:[[376,306],[463,278],[476,279],[473,329],[372,379],[371,356]]
      },
      rear:{
        rear:[[196,254],[235,235],[339,234],[469,235],[504,247],[509,398],[199,389],[196,346],[205,311]],
        skirts:[[48,292],[144,312],[151,351],[146,366],[42,345],[39,319]]
      }
    },
    viper:{
      front:{
        hood:[[22,253],[75,219],[170,210],[244,207],[331,212],[386,225],[329,246],[285,268],[230,290],[165,313],[69,309],[29,291]],
        front:[[5,278],[33,290],[83,309],[158,316],[226,312],[288,300],[311,284],[319,310],[307,365],[322,411],[6,425]],
        skirts:[[360,298],[444,270],[463,276],[465,326],[361,366],[354,348]]
      },
      rear:{
        rear:[[7,236],[48,228],[162,237],[281,236],[329,254],[337,301],[324,346],[338,389],[4,407]],
        skirts:[[371,294],[454,267],[467,286],[468,331],[369,365],[367,342]]
      }
    }
  };
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  function normalize(input = {}) {
    const result = {vehicle:own(VEHICLES,input.vehicle) ? input.vehicle : 'corvette'};
    for (const part of PARTS) result[part.id] = own(STYLES,input[part.id]) ? input[part.id] : 'sleek';
    return result;
  }
  function parse(search) { return normalize(Object.fromEntries(new URLSearchParams(search))); }
  function serialize(config) { return new URLSearchParams(normalize(config)).toString(); }
  function summary(config) {
    const c = normalize(config);
    return [['Vehicle',VEHICLES[c.vehicle]],...PARTS.map(p=>[p.label,STYLES[c[p.id]]])];
  }
  function renderPlan(config,view) {
    const c=normalize(config), side=view==='rear'?'rear':'front';
    return {vehicle:c.vehicle,view:side,base:'sleek',layers:Object.entries(MASKS[c.vehicle][side]).map(([part,polygon])=>({part,style:c[part],polygon})).filter(layer=>layer.style!=='sleek')};
  }
  function tile(ctx,atlas,style,view){
    const w=atlas.naturalWidth/3,h=atlas.naturalHeight/2;
    ctx.drawImage(atlas,w*STYLE_INDEX[style],view==='rear'?h:0,w,h,0,0,SIZE,SIZE);
  }
  function polygonPath(ctx,points) {
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
  }
  function makeRenderer(doc) {
    const cache=new Map(),masks=new Map(),scratch=doc.createElement('canvas');
    scratch.width=scratch.height=SIZE;
    const scratchCtx=scratch.getContext('2d');
    function load(vehicle){
      if(!cache.has(vehicle)) cache.set(vehicle,new Promise((resolve,reject)=>{
        const image=new doc.defaultView.Image();
        image.onload=()=>image.naturalWidth>=3&&image.naturalHeight>=2?resolve(image):reject(new Error('Invalid vehicle preview.'));
        image.onerror=()=>reject(new Error('The vehicle preview could not load. Refresh and try again.'));
        image.src='/img/products/kits/'+vehicle+'.webp';
      }).catch(err=>{cache.delete(vehicle);throw err;}));
      return cache.get(vehicle);
    }
    function mask(vehicle,view,part,polygon){
      const key=[vehicle,view,part].join(':');
      if(!masks.has(key)){
        const canvas=doc.createElement('canvas');canvas.width=canvas.height=SIZE;
        const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.filter='blur(2px)';polygonPath(ctx,polygon);ctx.fill();ctx.filter='none';
        masks.set(key,canvas);
      }
      return masks.get(key);
    }
    function draw(canvas,atlas,config,view){
      canvas.width=canvas.height=SIZE;
      const ctx=canvas.getContext('2d'),p=renderPlan(config,view);
      tile(ctx,atlas,p.base,p.view);
      for(const layer of p.layers){
        scratchCtx.clearRect(0,0,SIZE,SIZE);
        scratchCtx.globalCompositeOperation='source-over';
        tile(scratchCtx,atlas,layer.style,p.view);
        scratchCtx.globalCompositeOperation='destination-in';
        scratchCtx.drawImage(mask(p.vehicle,p.view,layer.part,layer.polygon),0,0);
        scratchCtx.globalCompositeOperation='source-over';
        ctx.drawImage(scratch,0,0);
      }
      return canvas;
    }
    return {load,draw};
  }
  function quoteData(config,details,reference,files) {
    return {kind:'kit',name:details.name.trim(),email:details.email.trim(),honey:details.honey||'',product:'Carbon fiber body kit',reference,
      quote:'Custom fabrication quote requested. Final pricing and fitment pending review.',settings:{config:normalize(config),notes:(details.notes||'').trim()},files};
  }
  function init(doc) {
    if (!doc.querySelector('[data-kit-designer]')) return;
    const byId = id=>doc.getElementById(id);
    const make = (tag,cls,text)=>{const el=doc.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el;};
    const stage = byId('kit-stage'), vehicle = byId('kit-vehicle'), compare = byId('kit-compare'), parts = byId('kit-parts'), dialog = byId('kit-dialog');
    const win=doc.defaultView, configs=new Map(), renderer=makeRenderer(doc), mail=win.BlackbeardInvoiceMail;
    const initialStatus='Your selected parts and both vehicle mockups will be sent to Blackbeard. No payment will be taken.';
    let config=parse(win.location.search), active=PARTS[0], view='front', sequence=0, ready=false, sending=false, snapshot=null;
    configs.set(config.vehicle,config);
    const url=()=>win.location.origin+win.location.pathname+'?'+serialize(config);
    const renderSummary=(target,withVehicle=false)=>{target.replaceChildren(); for(const [key,val] of summary(config).slice(withVehicle?0:1)){const row=make('div');row.append(make('dt','',key),make('dd','',val));target.append(row);}};
    const refs=new Map(), comparisons=new Map(), viewButtons=Array.from(doc.querySelectorAll('[data-kit-view]'));
    const canvasOf=()=>{const canvas=make('canvas','kit-mockup');canvas.setAttribute('aria-hidden','true');return canvas;};
    for(const p of PARTS) {
      const card=make('div','kit-part'), focus=make('button','kit-part-focus'), thumb=canvasOf(), field=make('div'), title=make('label','kit-part-title',p.label), select=make('select');
      focus.type='button';focus.setAttribute('aria-label','Preview '+p.label.toLowerCase());focus.append(thumb);select.id='kit-part-'+p.id;title.htmlFor=select.id;
      for(const [key,label] of Object.entries(STYLES)) { const opt=make('option','',label);opt.value=key;select.append(opt); }
      focus.addEventListener('click',()=>{active=p;view=p.view;render();});
      select.addEventListener('change',()=>{config[p.id]=select.value;active=p;view=p.view;render();});
      field.append(title,select);card.append(focus,field);parts.append(card);refs.set(p.id,{card,focus,thumb,select});
    }
    for(const [key,label] of Object.entries(STYLES)) {
      const button=make('button','kit-style-button'), image=canvasOf();
      button.type='button';button.append(image,make('span','',label));compare.append(button);
      button.addEventListener('click',()=>{config[active.id]=key;view=active.view;render();});comparisons.set(key,{button,image});
    }
    async function drawImages(){
      const id=++sequence,c=normalize(config),shown=view,p=active;
      ready=false;byId('kit-quote-open').disabled=true;stage.setAttribute('aria-busy','true');
      byId('kit-render-status').textContent='Updating preview…';
      try{
        const atlas=await renderer.load(c.vehicle);
        if(id!==sequence)return;
        renderer.draw(stage,atlas,c,shown);
        stage.style.visibility='visible';
        for(const part of PARTS)renderer.draw(refs.get(part.id).thumb,atlas,c,part.view);
        for(const [key,ref] of comparisons)renderer.draw(ref.image,atlas,{...c,[p.id]:key},p.view);
        ready=true;byId('kit-quote-open').disabled=!mail?.configured();
        byId('kit-render-status').textContent=mail?.configured()?'':'Quote delivery is temporarily unavailable.';
      }catch(error){if(id===sequence){stage.style.visibility='hidden';byId('kit-render-status').textContent=error.message||'The vehicle preview could not load.';}}
      finally{if(id===sequence)stage.setAttribute('aria-busy','false');}
    }
    function render() {
      if(vehicle.value!==config.vehicle)vehicle.value=config.vehicle;
      byId('kit-vehicle-title').textContent=VEHICLES[config.vehicle];byId('kit-preview-label').textContent=active.label+' · '+STYLES[config[active.id]];
      stage.setAttribute('aria-label',VEHICLES[config.vehicle]+' custom '+view+' mockup. '+summary(config).slice(1).map(r=>r.join(': ')).join(', '));
      for(const b of viewButtons)b.setAttribute('aria-pressed',String(b.dataset.kitView===view));
      for(const p of PARTS) {const ref=refs.get(p.id);if(ref.select.value!==config[p.id])ref.select.value=config[p.id];ref.card.classList.toggle('is-active',active.id===p.id);ref.focus.setAttribute('aria-pressed',String(active.id===p.id));}
      for(const [key,ref] of comparisons) {ref.button.setAttribute('aria-pressed',String(config[active.id]===key));ref.button.setAttribute('aria-label',active.label+': '+STYLES[key]);}
      renderSummary(byId('kit-summary'));try{win.history.replaceState(null,'',url());}catch{}byId('kit-copy-status').textContent='';byId('kit-copy-fallback').hidden=true;
      drawImages();
    }
    viewButtons.forEach(b=>b.addEventListener('click',()=>{view=b.dataset.kitView;render();}));
    vehicle.addEventListener('change',()=>{config=configs.get(vehicle.value)||normalize({vehicle:vehicle.value});configs.set(config.vehicle,config);render();});
    byId('kit-copy').addEventListener('click',async()=>{const status=byId('kit-copy-status'),fallback=byId('kit-copy-fallback');try{await win.navigator.clipboard.writeText(url());status.textContent='Configuration link copied.';}catch{fallback.value=url();fallback.hidden=false;fallback.focus();fallback.select();status.textContent='Copy the selected link to share your configuration.';}});
    const submit=byId('kit-submit'),response=byId('kit-response'),quoteFields=['kit-name','kit-email','kit-notes','kit-close'].map(byId);
    const reference=()=>typeof win.crypto?.randomUUID==='function'?win.crypto.randomUUID():'BB-'+Date.now()+'-'+Math.random().toString(36).slice(2);
    const jpeg=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Preview attachment could not be created.')),'image/jpeg',.9));
    byId('kit-quote-open').addEventListener('click',async()=>{
      if(!ready||sending)return;
      const c=normalize(config),key=serialize(c);
      // Retain the same reference when retrying an uncertain result; changed designs get a new request.
      if(!snapshot||snapshot.key!==key)snapshot={key,config:c,reference:reference(),sent:false};
      renderSummary(byId('kit-dialog-details'),true);
      submit.disabled=true;response.textContent='Preparing both vehicle views…';dialog.showModal();
      try{
        const atlas=await renderer.load(c.vehicle);
        const front=byId('kit-quote-front'),back=byId('kit-quote-back');
        renderer.draw(front,atlas,c,'front');renderer.draw(back,atlas,c,'rear');
        snapshot.previews=[{canvas:front,name:'front-mockup.jpg'},{canvas:back,name:'back-mockup.jpg'}];
        submit.disabled=snapshot.sent;
        submit.textContent=snapshot.sent?'Request sent':'Send quote request →';
        response.textContent=snapshot.sent?'Request accepted. Reference: '+snapshot.reference+'.':initialStatus;
      }catch(err){response.textContent=err.message;submit.disabled=true;}
    });
    byId('kit-close').addEventListener('click',()=>{if(!sending)dialog.close();});
    dialog.addEventListener('cancel',e=>{if(sending)e.preventDefault();});
    byId('kit-form').addEventListener('submit',async event=>{
      event.preventDefault();if(!snapshot?.previews||snapshot.sent||sending||!event.currentTarget.reportValidity())return;
      const details={name:byId('kit-name').value,email:byId('kit-email').value,notes:byId('kit-notes').value,honey:byId('kit-website').value};
      sending=true;submit.disabled=true;quoteFields.forEach(f=>f.disabled=true);submit.textContent='Sending…';response.textContent='Sending your selected parts and both mockups…';
      try{
        const files=await Promise.all(snapshot.previews.map(async p=>({blob:await jpeg(p.canvas),name:p.name,kind:'mockup'})));
        await mail.send(quoteData(snapshot.config,details,snapshot.reference,files));
        snapshot.sent=true;submit.textContent='Request sent';response.textContent='Your quote request and both mockups were accepted by Google Mail. Reference: '+snapshot.reference+'.';
      }catch(err){response.textContent=err.message||'Unable to send the request. Your configuration is still here.';submit.textContent='Retry quote request →';}
      finally{sending=false;quoteFields.forEach(f=>f.disabled=false);submit.disabled=snapshot.sent;}
    });
    render();
  }
  return Object.freeze({VEHICLES,STYLES,PARTS,MASKS,normalize,parse,serialize,summary,renderPlan,makeRenderer,quoteData,init});
});
