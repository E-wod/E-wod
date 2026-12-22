const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const mosaic=require('../products/mosaic.js');
const textArt=require('../products/text-art.js');
const pricing=require('../products/pricing.js');
function close(a,b){assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);}
test('wave applies across each row and column for all 165 supported grid dimensions',()=>{
 for(let rows=2;rows<=16;rows++)for(let cols=2;cols<=12;cols++){
  const {tw,th,iw,ih}=mosaic.geometry(900,1080,cols,rows,75,192,192);
  for(const [x,y,phaseX,phaseY] of [[0,0,0,0],[70,-60,0,0],[-100,100,20,-35]]){
   const tiles=mosaic.tiles(900,1080,cols,rows,75,192,192,x,y,50,phaseX,phaseY);
   const seenRows=new Set(),seenCols=new Set();
   for(const t of tiles){
    seenRows.add((t.row%rows+rows)%rows);seenCols.add((t.col%cols+cols)%cols);
    close(t.x,t.col*tw+(tw-iw)/2+Math.abs(t.row%2)*tw/2+tw*(phaseX+x*mosaic.wave(t.row,rows))/100);
    close(t.y,t.row*th+(th-ih)/2+th*(phaseY+y*mosaic.wave(t.col,cols))/100);
    close(t.iw,iw);close(t.ih,ih);
   }
   assert.equal(seenRows.size,rows);assert.equal(seenCols.size,cols);
  }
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
  assert.ok(html.indexOf('text-art.js')<html.indexOf('/products/apparel.js'));
  const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
 }
});
