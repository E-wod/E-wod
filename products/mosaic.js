/* Deterministic, non-destructive local mosaic preparation. */
(function (root,factory) {
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.BlackbeardMosaic=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const alphaThreshold=12;
  const sq=(n)=>n*n;
  const distance=(d,i,c)=>sq(d[i]-c[0])+sq(d[i+1]-c[1])+sq(d[i+2]-c[2]);
  function preparePixels(rgba,width,height,{remove=true,tolerance=34}={}){
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||rgba.length!==width*height*4)throw new TypeError('Invalid image pixels');
    const data=new Uint8ClampedArray(rgba),n=width*height;
    let removed=0,method='original',edgeTransparent=0;
    const edge=[];
    for(let x=0;x<width;x++){edge.push(x);if(height>1)edge.push((height-1)*width+x);}
    for(let y=1;y<height-1;y++){edge.push(y*width);if(width>1)edge.push(y*width+width-1);}
    for(const p of edge)if(data[p*4+3]<220)edgeTransparent++;
    // A transparent upload may already have intentional, carefully prepared edges.
    // Never color-key it merely because some foreground color appears at the border.
    if(edgeTransparent>0)method='transparent';
    else if(remove){
      // Estimate a single dominant near-uniform perimeter color. Only if most of
      // the perimeter agrees is it identified as background, preventing aggressive
      // removal of photographs and artwork that deliberately fills the frame.
      const samples=edge.filter((p,i)=>i%Math.max(1,Math.floor(edge.length/256))===0);
      const radius=Math.max(5,Math.min(100,Number(tolerance)||34)),limit=radius*radius;
      let best=null,support=0;
      for(const p of samples){
        const i=p*4,c=[data[i],data[i+1],data[i+2]];
        let matches=0;for(const q of samples)if(distance(data,q*4,c)<=limit)matches++;
        if(matches>support){support=matches;best=c;}
      }
      if(best&&support/samples.length>=.66){
        // Refine the dominant color with its supporting edge samples.
        const sums=[0,0,0];let total=0;
        for(const p of samples){const i=p*4;if(distance(data,i,best)<=limit){sums[0]+=data[i];sums[1]+=data[i+1];sums[2]+=data[i+2];total++;}}
        best=sums.map(v=>v/Math.max(total,1));
        // Flood only edge-connected pixels, preserving same-color interior artwork.
        const visited=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=0;
        function push(p){if(p<0||p>=n||visited[p])return;visited[p]=1;const i=p*4;if(distance(data,i,best)<=limit||data[i+3]<=alphaThreshold)queue[tail++]=p;}
        edge.forEach(push);
        while(head<tail){
          const p=queue[head++],x=p%width,y=(p-x)/width,i=p*4;
          if(data[i+3]>alphaThreshold){data[i+3]=0;removed++;}
          if(x>0)push(p-1);if(x<width-1)push(p+1);if(y>0)push(p-width);if(y<height-1)push(p+width);
        }
        // A uniform image should not disappear. Leave it intact if no meaningful foreground remains.
        if(removed<n*.985&&removed>0)method='removed';
        else {data.set(rgba);removed=0;method='no-foreground';}
      }else method='complex';
    }
    let minX=width,minY=height,maxX=-1,maxY=-1,count=0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(data[(y*width+x)*4+3]>alphaThreshold){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);count++;}
    if(maxX<0){return {data:new Uint8ClampedArray(rgba),bounds:[0,0,width,height],method:'no-foreground',removed:0,empty:true};}
    // A one-pixel antialiasing margin avoids hard-cropping soft graphic edges.
    minX=Math.max(0,minX-1);minY=Math.max(0,minY-1);maxX=Math.min(width-1,maxX+1);maxY=Math.min(height-1,maxY+1);
    return {data,bounds:[minX,minY,maxX-minX+1,maxY-minY+1],method,removed,empty:false,coverage:count/n};
  }
  function geometry(width,height,columns,rows,scale,motifWidth,motifHeight){
    const tw=width/columns,th=height/rows,r=Math.min(tw/motifWidth,th/motifHeight)*.92*(scale/100);
    return {tw,th,iw:motifWidth*r,ih:motifHeight*r};
  }
  // One full sinusoidal cycle across the chosen row/column count. A
  // quarter-cell sample phase avoids the two-cell zero-amplitude case.
  // Each row/column is sampled regardless of density, including overscan cells.
  function wave(index,count){
    const sample=i=>Math.sin(2*Math.PI*(i+.25)/count);
    let peak=0;for(let i=0;i<count;i++)peak=Math.max(peak,Math.abs(sample(i)));
    return peak?sample(index)/peak:0;
  }
  // Alternating adjacent motifs, independent of row/column count or smooth wave.
  // An even-index motif is on one side of its centerline; the next is opposite.
  const zigzag=index=>Math.abs(index%2)===0?1:-1;
  const intensity=value=>Math.max(0,Math.min(100,Number(value)||0))/100;
  function tiles(width,height,columns,rows,scale,motifWidth,motifHeight,horizontalZigzag=0,verticalZigzag=0,waveIntensity=0,phaseX=0,phaseY=0){
    const {tw,th,iw,ih}=geometry(width,height,columns,rows,scale,motifWidth,motifHeight),out=[];
    // Horizontal traversal: y alternates for EVERY neighboring column.
    // Vertical traversal: x alternates for EVERY neighboring row.
    // The whole mosaic also bends smoothly along both axes, using the same
    // independent intensity slider and one complete cycle across each axis.
    // A quarter-cell excursion on each side reaches a half-cell separation.
    // Larger excursions appear to straighten a repeating grid again, because
    // adjacent motifs become closer to the next row/column's motif.
    const zigY=intensity(horizontalZigzag)*.25*th,zigX=intensity(verticalZigzag)*.25*tw;
    const amplitude=intensity(waveIntensity)*.60;
    const shiftX=phaseX/100*tw,shiftY=phaseY/100*th;
    const shiftRows=Array.from({length:rows+6},(_,i)=>amplitude*tw*wave(i-3,rows)+zigX*zigzag(i-3));
    const shiftCols=Array.from({length:columns+6},(_,i)=>amplitude*th*wave(i-3,columns)+zigY*zigzag(i-3));
    for(let row=-3;row<=rows+2;row++)for(let col=-3;col<=columns+2;col++){
      const x=col*tw+shiftX+shiftRows[row+3]+(tw-iw)/2;
      const y=row*th+shiftY+shiftCols[col+3]+(th-ih)/2;
      if(x+iw>=0&&x<=width&&y+ih>=0&&y<=height)out.push({x,y,iw,ih,row,col});
    }
    return out;
  }
  return Object.freeze({preparePixels,geometry,wave,zigzag,tiles});
});

