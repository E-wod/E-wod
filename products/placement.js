/* Non-overlapping default placement for single-image apparel artwork. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.BlackbeardPlacement=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function rectangle(region,art,width=900,height=900){
    const [x,y,w,h]=region,rw=w*width,rh=h*height;
    const r=Math.min(rw/art.width,rh/art.height)*art.scale/100;
    const dw=art.width*r,dh=art.height*r,freeX=rw-dw,freeY=rh-dh;
    return {dx:x*width+freeX*(1+art.x/100)/2,dy:y*height+freeY*(1+art.y/100)/2,dw,dh,freeX,freeY};
  }
  function intersection(a,b,gap=0){
    return Math.max(0,Math.min(a.dx+a.dw,b.dx+b.dw+gap)-Math.max(a.dx,b.dx-gap))*
      Math.max(0,Math.min(a.dy+a.dh,b.dy+b.dh+gap)-Math.max(a.dy,b.dy-gap));
  }
  function bestPlacement(regions,art,occupied,width=900,height=900){
    const preferred=regions.find(r=>r[0]===art.placement)||regions[0];
    const candidates=[preferred,...regions.filter(r=>r!==preferred)];
    if(!occupied.length)return {placement:preferred[0],scale:art.scale,x:art.x,y:art.y,overlap:0};
    const values=v=>[...new Set([v,0,-25,25,-50,50,-75,75,-100,100])].sort((a,b)=>Math.abs(a-v)-Math.abs(b-v));
    const scales=[...new Set([art.scale,...Array.from({length:18},(_,i)=>100-i*5).filter(s=>s<=art.scale),15])].filter(s=>s>=15).sort((a,b)=>b-a);
    const xs=values(art.x),ys=values(art.y);
    const gap=6;
    let best=null;
    function better(a,b){
      if(!b)return true;
      for(let i=0;i<a.length;i++){
        if(Math.abs(a[i]-b[i])>1e-9)return a[i]<b[i];
      }
      return false;
    }
    for(const scale of scales){
      for(let rank=0;rank<candidates.length;rank++){
        const [placement,,region]=candidates[rank];
        for(const x of xs)for(const y of ys){
          const box=rectangle(region,{...art,scale,x,y},width,height);
          const area=box.dw*box.dh;
          const overlap=occupied.reduce((n,b)=>n+intersection(box,b),0)/area;
          const crowding=occupied.reduce((n,b)=>n+intersection(box,b,gap),0)/area;
          const score=[overlap,crowding,-scale,rank,Math.abs(x-art.x)+Math.abs(y-art.y)];
          if(better(score,best?.score))best={placement,scale,x,y,overlap,score};
          // At the highest viable scale and preferred preset, use a clean
          // candidate. Continue across positions for the closest offset.
        }
      }
      if(best&&best.overlap===0&&best.score[1]===0)return best;
    }
    return best;
  }
  return Object.freeze({rectangle,intersection,bestPlacement});
});
