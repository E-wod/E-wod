/* Shared, deterministic product quoting rules. All monetary values are integer cents. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BlackbeardPricing = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const products = Object.freeze({
    tee: { label: 'Custom T-shirt', base: 1700, sizes:['XS','S','M','L','XL','2XL','3XL'] },
    hoodie: { label: 'Custom hoodie', base: 3500, sizes:['XS','S','M','L','XL','2XL','3XL'] },
    underwear: { label: 'Custom boxer briefs', base: 1500, sizes:['S','M','L','XL','2XL'] }
  });
  // The advertised base price is for Large. Each size step is $1.
  const sizeAdjustment = Object.freeze({XS:-300,S:-200,M:-100,L:0,XL:100,'2XL':200,'3XL':300});
  const colors = ['black','white','heather','navy','royal','red','forest','burgundy'];
  const minPrint = 400, maxPrint = 1400;
  // Normalized rectangles match the garment mockup. The price is linked to
  // relative print footprint, not an unvalidated physical inch measurement.
  const layouts = {
    tee:{
      front:[['full','Full front',[.27,.23,.46,.61]],['center','Center chest',[.31,.26,.38,.32]],['left','Left chest',[.54,.27,.15,.15]],['right','Right chest',[.31,.27,.15,.15]]],
      back:[['full','Full back',[.27,.22,.46,.63]],['upper','Upper back',[.31,.26,.38,.28]],['lower','Lower back',[.31,.55,.38,.26]]]
    },
    hoodie:{
      front:[['center','Center chest',[.30,.32,.40,.28]],['left','Left chest',[.57,.30,.14,.14]],['right','Right chest',[.29,.30,.14,.14]],['full','Front panel',[.30,.30,.40,.31]]],
      back:[['full','Full back',[.27,.31,.46,.52]],['upper','Upper back',[.31,.32,.38,.25]],['lower','Lower back',[.31,.54,.38,.27]]]
    },
    underwear:{
      front:[['left','Left leg',[.67,.37,.22,.36]],['right','Right leg',[.11,.37,.22,.36]],['full','Across front',[.14,.31,.72,.40]]],
      back:[['full','Across back',[.14,.31,.72,.40]],['left','Left leg',[.11,.37,.22,.36]],['right','Right leg',[.67,.37,.22,.36]]]
    }
  };
  const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
  function intIn(n,min,max,label){
    if(!Number.isInteger(n)||n<min||n>max)throw new Error('Invalid '+label+'.');
    return n;
  }
  function singleSideQuote(product,side,art){
    if(art===null||art===undefined)return {cents:0,coverage:0,label:'No print'};
    const regions=layouts[product][side];
    if(!regions)throw new Error('Invalid print side.');
    if(!art||typeof art!=='object')throw new Error('Invalid artwork.');
    const placement=regions.find(r=>r[0]===art.placement);
    if(!placement)throw new Error('Invalid print placement.');
    const scale=intIn(art.scale,15,100,'artwork scale');
    const width=intIn(art.width,1,50000,'artwork width'),height=intIn(art.height,1,50000,'artwork height');
    const [,,rw,rh]=placement[2], fraction=scale/100;
    const maxArea=Math.max(...regions.map(r=>r[2][2]*r[2][3]));
    let footprint;
    if(art.pattern==='single'){
      const fit=Math.min(rw/width,rh/height)*fraction;
      footprint=width*fit*height*fit;
    }else if(art.pattern==='grid'){
      // Mosaic fills the full silhouette, regardless of placement. Cost is
      // estimated using the motif footprint per repeating cell (not the prior
      // single-image print area). Keep the configured per-side price range.
      const cols=intIn(art.cols,2,12,'grid columns'),rows=intIn(art.rows,2,16,'grid rows');
      const cellW=1/cols,cellH=1/rows;
      const fit=Math.min(cellW/width,cellH/height)*.92;
      const fullDensity=clamp(width*fit*height*fit/(cellW*cellH),0,1);
      const density=fullDensity*fraction*fraction;
      // Partial-coverage motifs still require an all-over printing process.
      const factor=clamp((fraction-.35)/.65,0,1)*(.5+.5*Math.sqrt(fullDensity));
      return {cents:Math.round(minPrint+(maxPrint-minPrint)*factor),coverage:density,label:'All-over mosaic'};
    }else throw new Error('Invalid artwork layout.');
    // Convert area to an equivalent linear size and price on a sliding scale:
    // a full-size print with compatible aspect ratio reaches the maximum.
    const relativeSize=clamp(Math.sqrt(footprint/maxArea),0,1);
    const fullScaleSize=clamp(relativeSize/fraction,0,1);
    const factor=clamp((fraction-.35)/.65,0,1)*fullScaleSize;
    return {cents:Math.round(minPrint+(maxPrint-minPrint)*factor),coverage:footprint/maxArea,label:placement[1]};
  }
  function sideQuote(product,side,art){
    // The advertised $4–$14 range remains a per-side charge even with layers.
    // Combine each layer's scale-dependent premium and a small $1 layer
    // handling allowance, capped at the maximum for the entire side.
    if(!Array.isArray(art))return singleSideQuote(product,side,art);
    if(!art.length)return {cents:0,coverage:0,label:'No print'};
    if(art.length>6||art.some(a=>!a||typeof a!=='object'||Array.isArray(a)))throw new Error('Invalid artwork layers.');
    const quotes=art.map(a=>singleSideQuote(product,side,a));
    if(quotes.length===1)return quotes[0];
    const premium=quotes.reduce((sum,q)=>sum+q.cents-minPrint,0)+100*(quotes.length-1);
    return {cents:Math.min(maxPrint,minPrint+premium),coverage:clamp(quotes.reduce((sum,q)=>sum+q.coverage,0),0,1),label:quotes.length+' artwork layers'};
  }
  function quote(config){
    if(!config||!Object.prototype.hasOwnProperty.call(products,config.product))throw new Error('Invalid product.');
    const product=products[config.product];
    const quantity=intIn(config.quantity,1,100,'quantity');
    if(!product.sizes.includes(config.size))throw new Error('Invalid garment size.');
    if(!colors.includes(config.color))throw new Error('Invalid garment color.');
    const front=sideQuote(config.product,'front',config.front),back=sideQuote(config.product,'back',config.back);
    const base=product.base+sizeAdjustment[config.size];
    const unit=base+front.cents+back.cents;
    return {base,front:front.cents,back:back.cents,unit,quantity,total:unit*quantity,
      frontLabel:front.label,backLabel:back.label};
  }
  return Object.freeze({products,colors,layouts,minPrint,maxPrint,quote});
});
