/* Local, face-first semantic portrait matting. Model assets load on demand;
   uploaded pixels are processed in the browser, not sent to a removal API. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.BlackbeardPortrait=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const SDK='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
  const MODEL='https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  let loading;
  function getSegmenter(){
    if(!loading){
      loading=(async()=>{
        const {FilesetResolver,ImageSegmenter}=await import(SDK+'/vision_bundle.mjs');
        const files=await FilesetResolver.forVisionTasks(SDK+'/wasm');
        return ImageSegmenter.createFromOptions(files,{baseOptions:{modelAssetPath:MODEL,delegate:'CPU'},runningMode:'IMAGE',outputCategoryMask:false,outputConfidenceMasks:true});
      })().catch(e=>{loading=null;throw e;});
    }
    return loading;
  }
  // Confidence arrays are copied inside the callback, before MediaPipe frees them.
  async function analyze(image){
    const segmenter=await getSegmenter();
    // Keep inference inputs small, as the model itself operates at 256 x 256.
    const scale=Math.min(1,512/Math.max(image.width,image.height));
    const input=document.createElement('canvas');
    input.width=Math.max(1,Math.round(image.width*scale));input.height=Math.max(1,Math.round(image.height*scale));
    const ctx=input.getContext('2d');ctx.drawImage(image,0,0,input.width,input.height);
    await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
    let output;
    segmenter.segment(input,result=>{
      const masks=result.confidenceMasks;
      if(!masks||masks.length!==6)throw new Error('Portrait mask is unavailable.');
      output={width:masks[0].width,height:masks[0].height,channels:masks.map(m=>new Float32Array(m.getAsFloat32Array()))};
    });
    if(!output)throw new Error('Portrait segmentation did not finish.');
    return output;
  }
  // Distance from the nearest confident head pixel, in mask pixels. Used to
  // keep glasses/hats near the head instead of retaining unrelated accessories.
  function headDistance(head,w,h,threshold=.48){
    const n=w*h,d=new Float32Array(n);
    for(let i=0;i<n;i++)d[i]=head[i]>=threshold?0:1e6;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const p=y*w+x; if(x)d[p]=Math.min(d[p],d[p-1]+1);if(y)d[p]=Math.min(d[p],d[p-w]+1);
    }
    for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){
      const p=y*w+x;if(x<w-1)d[p]=Math.min(d[p],d[p+1]+1);if(y<h-1)d[p]=Math.min(d[p],d[p+w]+1);
    }
    return d;
  }
  // Only keep connected foreground components that include a credible face.
  // This avoids extracting a body, object, or false-positive hair on its own.
  function keepFaceComponents(prob,face,w,h,threshold=.10){
    const n=w*h,seen=new Uint8Array(n),keep=new Uint8Array(n),queue=new Int32Array(n);
    const minFace=Math.max(3,Math.ceil(n*.000035));
    for(let start=0;start<n;start++){
      if(seen[start]||prob[start]<threshold)continue;
      let front=0,end=0,faceCount=0;
      const push=p=>{if(!seen[p]&&prob[p]>=threshold){seen[p]=1;queue[end++]=p;}};
      push(start);
      while(front<end){
        const p=queue[front++],x=p%w,y=Math.floor(p/w);if(face[p]>=.36)faceCount++;
        if(x)push(p-1);if(x<w-1)push(p+1);if(y)push(p-w);if(y<h-1)push(p+w);
        if(x&&y)push(p-w-1);if(x<w-1&&y)push(p-w+1);if(x&&y<h-1)push(p+w-1);if(x<w-1&&y<h-1)push(p+w+1);
      }
      if(faceCount>=minFace)for(let i=0;i<end;i++)keep[queue[i]]=1;
    }
    return keep;
  }
  function createAlpha(mask,mode='face',strength=34){
    const {width:w,height:h,channels}=mask,n=w*h;
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||channels?.length!==6||channels.some(c=>c.length!==n))throw new Error('Invalid portrait mask.');
    const [bg,hair,skin,face,clothes,accessory]=channels,head=new Float32Array(n),prob=new Float32Array(n);
    for(let p=0;p<n;p++)head[p]=clamp(hair[p]+face[p],0,1);
    if(mode==='person'){
      for(let p=0;p<n;p++)prob[p]=clamp(hair[p]+skin[p]+face[p]+clothes[p]+accessory[p],0,1);
    }else{
      const dist=headDistance(head,w,h,.35),faceDist=headDistance(face,w,h,.36),radius=Math.max(2,Math.round(Math.min(w,h)*.09)),skinRadius=Math.max(2,Math.round(Math.min(w,h)*.035));
      for(let p=0;p<n;p++){
        const near=clamp(1-dist[p]/radius,0,1);
        // Favor face and hair; glasses and nearby headwear can remain.
        const close=clamp(1-faceDist[p]/skinRadius,0,1);
        // A conservative nearby skin allowance protects ears, temples and jaw
        // against misclassification as body skin; never expands into clothes.
        prob[p]=clamp(head[p]+accessory[p]*near*.95+skin[p]*close*.9,0,1);
      }
    }
    const keep=keepFaceComponents(prob,face,w,h),alpha=new Uint8ClampedArray(n);
    const low=.07+clamp((Number(strength)-8)/92,0,1)*.23,high=Math.min(.86,low+.36);
    let count=0;
    for(let p=0;p<n;p++){
      if(!keep[p])continue;
      // Preserve a credible face even at high edge-cleanup settings.
      const v=clamp((Math.max(prob[p],face[p]*1.30)-low)/(high-low),0,1);
      alpha[p]=Math.round(255*v*v*(3-2*v));if(alpha[p]>32)count++;
    }
    // Remove detached cutout islands that are only joined to the face through
    // near-transparent model noise. Keep a two-pixel feather around the core.
    const soft=Float32Array.from(alpha,v=>v/255);
    const anchored=keepFaceComponents(soft,face,w,h,.22);
    const distance=headDistance(anchored,w,h);
    count=0;
    for(let i=0;i<n;i++){
      if(distance[i]>2)alpha[i]=0;
      if(alpha[i]>32)count++;
    }
    if(count<Math.max(2,Math.ceil(n*.00005)))return null;
    // Feather the opacity, not RGB: retain photographic detail inside the cutout.
    // Small synthetic masks are left unblurred; real model masks get a soft edge.
    const radius=Math.min(3,Math.max(0,Math.round(Math.min(w,h)*.006)));
    return {width:w,height:h,alpha:radius?featherMask(alpha,w,h,radius):alpha};
  }

  function featherMask(alpha,w,h,radius){
    if(!radius)return new Uint8ClampedArray(alpha);
    const temp=new Float32Array(w*h),out=new Uint8ClampedArray(w*h);
    // Separable triangular filter, preserving opacity on continuous interiors.
    const r=Math.max(1,Math.min(5,Math.round(radius))),norm=(r+1)*(r+1);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      let sum=0;for(let d=-r;d<=r;d++)sum+=alpha[y*w+clamp(x+d,0,w-1)]*(r+1-Math.abs(d));
      temp[y*w+x]=sum/norm;
    }
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      let sum=0;for(let d=-r;d<=r;d++)sum+=temp[clamp(y+d,0,h-1)*w+x]*(r+1-Math.abs(d));
      out[y*w+x]=sum/norm;
    }
    return out;
  }
  function featherCrop(rgba,w,h,crop,percent=3){
    const data=new Uint8ClampedArray(rgba),r=Math.min(Math.min(w,h)/2,Math.max(0,Math.min(w,h)*percent/100));
    if(!r||!Object.values(crop).some(v=>v>0))return data;
    // Fade only edges the customer intentionally cropped. A soft transparency
    // ramp makes the print blend into fabric without blurring facial detail.
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      let d=r;
      if(crop.left>0)d=Math.min(d,x);
      if(crop.right>0)d=Math.min(d,w-1-x);
      if(crop.top>0)d=Math.min(d,y);
      if(crop.bottom>0)d=Math.min(d,h-1-y);
      if(d>=r)continue;
      const u=clamp(d/r,0,1),i=(y*w+x)*4+3;
      data[i]=Math.round(data[i]*u*u*(3-2*u));
    }
    return data;
  }
  // Resample the soft mask with bilinear interpolation; never make previously
  // transparent pixels opaque. Bounds and cropping are handled by the designer.
  function applyAlpha(rgba,width,height,mask){
    const {width:mw,height:mh,alpha}=mask,data=new Uint8ClampedArray(rgba);
    for(let y=0;y<height;y++){
      const sy=clamp((y+.5)*mh/height-.5,0,mh-1),y0=Math.floor(sy),y1=Math.min(mh-1,y0+1),dy=sy-y0;
      for(let x=0;x<width;x++){
        const sx=clamp((x+.5)*mw/width-.5,0,mw-1),x0=Math.floor(sx),x1=Math.min(mw-1,x0+1),dx=sx-x0;
        const a=alpha[y0*mw+x0]*(1-dx)+alpha[y0*mw+x1]*dx,b=alpha[y1*mw+x0]*(1-dx)+alpha[y1*mw+x1]*dx;
        const i=(y*width+x)*4+3;data[i]=Math.round(data[i]*(a*(1-dy)+b*dy)/255);
      }
    }
    return data;
  }
  return Object.freeze({analyze,createAlpha,applyAlpha,featherMask,featherCrop});
});
