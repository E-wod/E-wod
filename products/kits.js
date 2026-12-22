/* Carbon fiber concept configurator. All selections are independent and shareable. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.BlackbeardKits = api; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => api.init(document)); else api.init(document); }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const VEHICLES = Object.freeze({corvette:'2005 Chevrolet Corvette C6',charger:'2020 Dodge Charger',viper:'1996 Dodge Viper RT/10'});
  const STYLES = Object.freeze({sleek:'Sleek smooth',aggressive:'Aggressive rugged',race:'Grand Prix race spec'});
  const PARTS = Object.freeze([{id:'hood',label:'Hood',view:'front'},{id:'front',label:'Front bumper',view:'front'},{id:'skirts',label:'Side skirts',view:'rear'},{id:'rear',label:'Rear bumper',view:'rear'}].map(Object.freeze));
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
  function requestText(config, details, url) {
    return ['Hello Blackbeard Graphics,','', 'I would like a custom fabrication quote for this carbon fiber body kit.','',...summary(config).map(pair=>pair.join(': ')),'','Name: '+String(details.name||'').trim(),'Email: '+String(details.email||'').trim(),'Fitment details / notes: '+(String(details.notes||'').trim()||'None provided'),'','Configuration: '+url,'','Please confirm fitment and final pricing.'].join('\n');
  }
  function mailto(config, details, url) {
    return 'mailto:mrericsouza@gmail.com?subject='+encodeURIComponent('Carbon fiber kit quote — '+VEHICLES[normalize(config).vehicle])+'&body='+encodeURIComponent(requestText(config,details,url));
  }
  function init(doc) {
    if (!doc.querySelector('[data-kit-designer]')) return;
    const byId = id=>doc.getElementById(id);
    const make = (tag,cls,text)=>{const el=doc.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el;};
    const stage = byId('kit-stage'), vehicle = byId('kit-vehicle'), compare = byId('kit-compare'), parts = byId('kit-parts'), dialog = byId('kit-dialog');
    const win=doc.defaultView, configs=new Map();
    let config=parse(win.location.search), active=PARTS[0];
    configs.set(config.vehicle,config);
    const url=()=>win.location.origin+win.location.pathname+'?'+serialize(config);
    const sprite=(el,style,view)=>{el.dataset.vehicle=config.vehicle;el.dataset.style=style;el.dataset.view=view;};
    const renderSummary=(target,withVehicle=false)=>{target.replaceChildren(); for(const [key,val] of summary(config).slice(withVehicle?0:1)){const row=make('div');row.append(make('dt','',key),make('dd','',val));target.append(row);}};
    const refs=new Map(), comparisons=new Map();
    for(const p of PARTS) {
      const card=make('div','kit-part'), focus=make('button','kit-part-focus kit-sprite'), field=make('div'), title=make('label','kit-part-title',p.label), select=make('select');
      focus.type='button';focus.setAttribute('aria-label','Preview '+p.label.toLowerCase());select.id='kit-part-'+p.id;title.htmlFor=select.id;
      for(const [key,label] of Object.entries(STYLES)) { const opt=make('option','',label);opt.value=key;select.append(opt); }
      focus.addEventListener('click',()=>{active=p;render();});select.addEventListener('focus',()=>{active=p;render();});
      select.addEventListener('change',()=>{config[p.id]=select.value;active=p;render();});
      field.append(title,select);card.append(focus,field);parts.append(card);refs.set(p.id,{card,focus,select});
    }
    for(const [key,label] of Object.entries(STYLES)) {
      const button=make('button','kit-style-button'), image=make('span','kit-sprite');
      button.type='button';image.setAttribute('aria-hidden','true');button.append(image,make('span','',label));compare.append(button);
      button.addEventListener('click',()=>{config[active.id]=key;render();});comparisons.set(key,{button,image});
    }
    function render() {
      vehicle.value=config.vehicle;
      byId('kit-vehicle-title').textContent=VEHICLES[config.vehicle];byId('kit-preview-label').textContent=active.label+' · '+STYLES[config[active.id]];
      sprite(stage,config[active.id],active.view);stage.setAttribute('aria-label',VEHICLES[config.vehicle]+' '+active.label+' '+STYLES[config[active.id]]+' concept reference');
      for(const p of PARTS) {const ref=refs.get(p.id);ref.select.value=config[p.id];ref.card.classList.toggle('is-active',active.id===p.id);ref.focus.setAttribute('aria-pressed',String(active.id===p.id));sprite(ref.focus,config[p.id],p.view);}
      for(const [key,ref] of comparisons) {sprite(ref.image,key,active.view);ref.button.setAttribute('aria-pressed',String(config[active.id]===key));ref.button.setAttribute('aria-label',active.label+': '+STYLES[key]);}
      renderSummary(byId('kit-summary'));win.history.replaceState(null,'',url());byId('kit-copy-status').textContent='';byId('kit-copy-fallback').hidden=true;
    }
    vehicle.addEventListener('change',()=>{config=configs.get(vehicle.value)||normalize({vehicle:vehicle.value});configs.set(config.vehicle,config);render();});
    byId('kit-copy').addEventListener('click',async()=>{const status=byId('kit-copy-status'),fallback=byId('kit-copy-fallback');try{await win.navigator.clipboard.writeText(url());status.textContent='Configuration link copied.';}catch{fallback.value=url();fallback.hidden=false;fallback.focus();fallback.select();status.textContent='Copy the selected link to share your configuration.';}});
    byId('kit-quote-open').addEventListener('click',()=>{renderSummary(byId('kit-dialog-details'),true);dialog.showModal();});
    byId('kit-close').addEventListener('click',()=>dialog.close());
    byId('kit-form').addEventListener('submit',event=>{event.preventDefault();if(!event.currentTarget.reportValidity())return;const details={name:byId('kit-name').value,email:byId('kit-email').value,notes:byId('kit-notes').value};win.location.href=mailto(config,details,url());byId('kit-response').textContent='Review and send the prepared request in your email app. Your request is not sent until you do so.';});
    render();
  }
  return Object.freeze({VEHICLES,STYLES,PARTS,normalize,parse,serialize,summary,requestText,mailto,init});
});
