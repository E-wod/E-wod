const test=require('node:test');
const assert=require('node:assert/strict');
const {createAlpha,applyAlpha,featherMask,featherCrop}=require('../products/portrait.js');
const W=24,H=24,N=W*H;
function scene(){
 const channels=Array.from({length:6},()=>new Float32Array(N));
 channels[0].fill(1);
 function pixel(x,y,k,p=1){
  const i=y*W+x;for(const c of channels)c[i]=0;
  channels[0][i]=1-p;channels[k][i]=p;
 }
 function rect(x1,y1,x2,y2,k,p){for(let y=y1;y<=y2;y++)for(let x=x1;x<=x2;x++)pixel(x,y,k,p);}
 // Hair, face, eyewear, torso, arms, and a separate faceless foreground.
 rect(6,2,14,5,1,1);rect(7,6,13,10,3,1);rect(8,7,12,7,5,1);
 rect(9,11,11,12,2,1);rect(5,13,15,21,4,1);rect(3,14,4,18,2,1);
 rect(19,14,22,20,4,1);rect(0,0,1,1,1,1);
 pixel(6,6,1,.4);
 return {width:W,height:H,channels};
}
const at=(mask,x,y)=>mask.alpha[y*W+x];
test('face priority preserves hair, face and nearby glasses while excluding clothes, arms and isolated hair',()=>{
 const alpha=createAlpha(scene(),'face',34);
 assert.ok(alpha);
 assert.equal(at(alpha,9,4),255);
 assert.equal(at(alpha,9,9),255);
 assert.ok(at(alpha,10,7)>0);
 assert.equal(at(alpha,10,15),0);
 assert.equal(at(alpha,3,16),0);
 assert.equal(at(alpha,20,16),0);
 assert.equal(at(alpha,0,0),0);
});
test('full-person mode retains body and face but rejects unattached faceless subjects',()=>{
 const alpha=createAlpha(scene(),'person',34);
 assert.equal(at(alpha,9,4),255);assert.equal(at(alpha,9,9),255);assert.equal(at(alpha,10,15),255);
 assert.equal(at(alpha,3,16),255);assert.equal(at(alpha,20,16),0);
});
test('when no credible face exists, do not erase the upload',()=>{
 const mask=scene();mask.channels[3].fill(0);
 assert.equal(createAlpha(mask,'face'),null);assert.equal(createAlpha(mask,'person'),null);
});
test('stronger edge cleanup reduces weak pixels without erasing the face',()=>{
 const gentle=createAlpha(scene(),'face',8),strong=createAlpha(scene(),'face',100);
 assert.ok(at(gentle,6,6)>at(strong,6,6));
 assert.equal(at(strong,9,9),255);
});
test('multiple separate faces are retained',()=>{
 const mask=scene();for(let y=3;y<7;y++)for(let x=18;x<22;x++){const i=y*W+x;mask.channels[0][i]=0;mask.channels[3][i]=1;}
 const alpha=createAlpha(mask,'face');assert.equal(at(alpha,9,9),255);assert.equal(at(alpha,19,4),255);
});
test('upsampling creates soft alpha edges, keeps RGB and never restores preexisting transparency',()=>{
 const original=new Uint8ClampedArray([100,20,50,0,100,20,50,100,100,20,50,255,100,20,50,255]);
 const out=applyAlpha(original,4,1,{width:2,height:1,alpha:new Uint8ClampedArray([0,255])});
 assert.deepEqual([...out],[100,20,50,0,100,20,50,25,100,20,50,191,100,20,50,255]);
 assert.equal(original[7],100);
});

test('eliminates detached hair islands connected only by translucent noise',()=>{
 const mask=scene();
 for(let y=11;y<=18;y++){const i=y*W+13;mask.channels[0][i]=.77;mask.channels[1][i]=.23;mask.channels[4][i]=0;}
 for(let y=19;y<=21;y++)for(let x=12;x<=15;x++){const i=y*W+x;mask.channels[0][i]=0;mask.channels[1][i]=1;mask.channels[4][i]=0;}
 const alpha=createAlpha(mask,'face',34);
 assert.equal(at(alpha,9,9),255);
 assert.equal(at(alpha,13,20),0);
});

test('near-face skin misclassification is preserved without retaining distant body skin',()=>{
 const m=scene();let i=6*W+6;
 for(const c of m.channels)c[i]=0;m.channels[2][i]=.85;m.channels[0][i]=.15;
 const a=createAlpha(m,'face',20);
 assert.ok(at(a,6,6)>0);assert.equal(at(a,3,16),0);
});
test('feather softens mask edges and preserves opaque interiors',()=>{
 const a=new Uint8ClampedArray(81);for(let y=2;y<7;y++)for(let x=2;x<7;x++)a[y*9+x]=255;
 const b=featherMask(a,9,9,1);
 assert.equal(b[4*9+4],255);assert.ok(b[4*9+1]>0&&b[4*9+1]<255);assert.ok(b[4*9+2]<255);assert.equal(b[0],0);
});
test('manual crop feathers only cropped sides; full image and internal details unchanged',()=>{
 const src=new Uint8ClampedArray(40*40*4).fill(255);
 const pixels=featherCrop(src,40,40,{left:10,right:0,top:0,bottom:0},10);
 assert.equal(pixels[3],0);assert.ok(pixels[7]>0&&pixels[7]<255);assert.equal(pixels[4*5+3],255);assert.equal(pixels[4*39+3],255);
 assert.deepEqual(featherCrop(src,40,40,{left:0,right:0,top:0,bottom:0},3),src);
});
