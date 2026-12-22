const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const mosaic=require('../products/mosaic.js');
const textArt=require('../products/text-art.js');
const pricing=require('../products/pricing.js');
function close(a,b){assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);}
test('independent wave and per-image zigzags apply to every tile at all 165 grid densities',()=>{
 for(let rows=2;rows<=16;rows++)for(let cols=2;cols<=12;cols++){
  const {tw,th,iw,ih}=mosaic.geometry(900,1080,cols,rows,75,192,192);
  for(const [h,v,w,phaseX,phaseY] of [[0,0,0,0,0],[100,0,0,0,0],[0,100,0,0,0],[0,0,100,0,0],[65,37,80,20,-35],[100,100,100,100,-100]]){
   const tiles=mosaic.tiles(900,1080,cols,rows,75,192,192,h,v,w,phaseX,phaseY);
   const seenRows=new Set(),seenCols=new Set();
   for(const t of tiles){
    seenRows.add((t.row%rows+rows)%rows);seenCols.add((t.col%cols+cols)%cols);
    const sign=i=>Math.abs(i%2)===0?1:-1;
    close(t.x,t.col*tw+(tw-iw)/2+tw*phaseX/100+tw*(.25*v/100*sign(t.row)+.6*w/100*mosaic.wave(t.row,rows)));
    close(t.y,t.row*th+(th-ih)/2+th*phaseY/100+th*(.25*h/100*sign(t.col)+.6*w/100*mosaic.wave(t.col,cols)));
    close(t.iw,iw);close(t.ih,ih);
   }
   assert.equal(seenRows.size,rows);assert.equal(seenCols.size,cols);
  }
 }
});
test('horizontal intensity alternates every successive column vertically, and vertical intensity alternates every successive row horizontally',()=>{
 const cols=8,rows=10,W=800,H=1000,tw=100,th=100;
 const lookup=(h,v,w=0,px=0,py=0)=>new Map(mosaic.tiles(W,H,cols,rows,75,100,100,h,v,w,px,py).map(t=>[t.row+','+t.col,t]));
 const baseline=lookup(0,0),horizontal=lookup(100,0),vertical=lookup(0,100),both=lookup(100,100);
 for(let row=1;row<rows-1;row++)for(let col=1;col<cols-1;col++){
   const id=row+','+col,b=baseline.get(id),h=horizontal.get(id),v=vertical.get(id),m=both.get(id);
   close(h.x,b.x);close(h.y-b.y,(col%2?-1:1)*.25*th);
   close(v.y,b.y);close(v.x-b.x,(row%2?-1:1)*.25*tw);
   close(m.x,v.x);close(m.y,h.y);
   if(col<cols-2)close((h.y-horizontal.get(row+','+(col+1)).y),2*(h.y-b.y));
   if(row<rows-2)close((v.x-vertical.get((row+1)+','+col).x),2*(v.x-b.x));
 }
 for(let i=-20;i<20;i++)assert.equal(mosaic.zigzag(i),-mosaic.zigzag(i+1));
});
test('zigzag intensity remains visually monotonic up to a half-cell stagger',()=>{
 const positions=intensity=>mosaic.tiles(800,1000,8,10,75,100,100,intensity,0,0);
 for(const intensity of [0,25,50,75,100]){
  const t=positions(intensity),a=t.find(p=>p.row===3&&p.col===2),b=t.find(p=>p.row===3&&p.col===3);
  close(Math.abs(a.y-b.y),100*.5*intensity/100);
 }
});
test('wave intensity bends the entire mosaic smoothly, and translation leaves both distortion controls unchanged',()=>{
 const settings=[800,1000,8,10,75,100,100];
 const map=(...args)=>new Map(mosaic.tiles(...settings,...args).map(t=>[t.row+','+t.col,t]));
 const regular=map(0,0,0),full=map(0,0,100),half=map(0,0,50),combined=map(70,30,65),translated=map(70,30,65,20,-30);
 for(let row=2;row<8;row++)for(let col=2;col<6;col++){
  const id=row+','+col,b=regular.get(id),f=full.get(id),h=half.get(id),m=combined.get(id),t=translated.get(id);
  close(h.x-b.x,(f.x-b.x)/2);close(h.y-b.y,(f.y-b.y)/2);
  close(f.x-b.x,.6*100*mosaic.wave(row,10));close(f.y-b.y,.6*100*mosaic.wave(col,8));
  close(t.x-m.x,20);close(t.y-m.y,-30);
 }
});
test('normalized wave has one cycle, opposing displacements, and a nonzero two-cell case',()=>{
 for(let n=2;n<=16;n++){
  const w=Array.from({length:n},(_,i)=>mosaic.wave(i,n));
  close(Math.max(...w.map(Math.abs)),1);assert.ok(Math.min(...w)<0);assert.ok(Math.max(...w)>0);
  close(w.reduce((a,b)=>a+b,0),0);
  for(let i=0;i<n;i++){close(mosaic.wave(i+n,n),w[i]);assert.notEqual(w[i],0);}
 }
});
test('text artwork offers four distinct typography styles and the full garment color palette',()=>{
 assert.equal(Object.keys(textArt.FONTS).length,4);
 assert.deepEqual(Object.keys(textArt.COLORS),pricing.colors);
 assert.equal(new Set(Object.keys(textArt.FONTS).map(f=>textArt.fontCSS(f))).size,4);
 assert.deepEqual(textArt.normalize({value:'  Hello\r\nworld  ',font:'invalid',color:'invalid'}),{value:'Hello\nworld',font:'sans',color:'white'});
 assert.equal(textArt.normalize({value:'a'.repeat(121)}).value.length,120);
 assert.deepEqual(textArt.linesFor('ABC DEFGH\nHI',s=>s.length,4),['ABC','DEFG','H','HI']);
});
test('text uses the existing print coverage quote and side price cap',()=>{
 const layer={placement:'full',scale:75,width:800,height:180,pattern:'single',cols:6,rows:10};
 for(const pattern of ['single','grid']){
  const a={...layer,pattern},b={...a,kind:'text',text:{value:'Blackbeard',font:'sans',color:'white'}};
  const config={product:'tee',size:'L',color:'black',quantity:1,front:[a],back:[]};
  assert.deepEqual(pricing.quote(config),pricing.quote({...config,front:[b]}));
  const multiple=pricing.quote({...config,front:[a,b,a,b,a,b]});
  assert.ok(multiple.front<=pricing.maxPrint);assert.ok(multiple.front>=pricing.quote(config).front);
 }
});
test('all three garment editors expose eight swatches, four fonts, and load text module before editor',()=>{
 for(const garment of ['t-shirts','hoodies','underwear']){
  const html=fs.readFileSync(require.resolve('../products/'+garment+'/index.html'),'utf8');
  assert.equal((html.match(/data-text-color="/g)||[]).length,8);
  for(const font of Object.keys(textArt.FONTS))assert.ok(html.includes('value="'+font+'"'));
  assert.ok(html.includes('id="custom-text"')&&html.includes('id="wave-reset"'));
  assert.ok(html.includes('Mosaic wave intensity')&&html.includes('id="grid-wave"')&&!html.includes('grid-stagger'));
  assert.ok(html.indexOf('text-art.js')<html.indexOf('/products/apparel.js'));
  const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
 }
});
