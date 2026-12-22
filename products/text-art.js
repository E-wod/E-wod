/* Editable text artwork rendered locally as a transparent, reusable canvas. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.BlackbeardTextArt=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const FONTS=Object.freeze({
    sans:{label:'Bold sans',style:'700',family:'"BB Bold Sans", Arial, Helvetica, sans-serif'},
    serif:{label:'Classic serif',style:'700',family:'"BB Classic Serif", Georgia, "Times New Roman", serif'},
    mono:{label:'Typewriter',style:'400',family:'"BB Typewriter", "Courier New", monospace'},
    script:{label:'Script',style:'700',family:'"BB Script", "Brush Script MT", "Segoe Script", cursive'}
  });
  const COLORS=Object.freeze({
    black:['Black','#19191b'],white:['White','#f2efea'],heather:['Heather gray','#96999a'],navy:['Navy','#182d4e'],
    royal:['Royal blue','#245baa'],red:['Red','#ad2938'],forest:['Forest green','#235a40'],burgundy:['Burgundy','#681f39']
  });
  const MAX_LENGTH=120, FONT_SIZE=120, LINE_HEIGHT=150, MAX_WIDTH=1080, MAX_CANVAS=1600;
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  function normalize(data={}){
    const value=typeof data.value==='string'?data.value.replace(/\r\n?/g,'\n').replace(/[\x00-\x09\x0b\x0c\x0e-\x1f\x7f]/g,'').slice(0,MAX_LENGTH).trim():'';
    return {value,font:own(FONTS,data.font)?data.font:'sans',color:own(COLORS,data.color)?data.color:'white'};
  }
  function fontCSS(id,size=FONT_SIZE){const f=FONTS[own(FONTS,id)?id:'sans'];return f.style+' '+size+'px '+f.family;}
  function linesFor(text,measure,maxWidth=MAX_WIDTH){
    const lines=[];
    for(const paragraph of text.split('\n')){
      if(!paragraph){lines.push('');continue;}
      let line='';
      // Keep whole words where possible, but wrap long unbroken words too.
      for(const token of paragraph.match(/\S+|\s+/gu)||[]){
        if(measure(line+token)<=maxWidth){line+=token;continue;}
        if(line.trim()){lines.push(line.trimEnd());line='';}
        if(!token.trim())continue;
        for(const ch of Array.from(token)){
          if(line&&measure(line+ch)>maxWidth){lines.push(line);line='';}
          line+=ch;
        }
      }
      lines.push(line.trimEnd());
    }
    return lines.length?lines:[''];
  }
  function render(createCanvas,settings){
    const data=normalize(settings);if(!data.value)throw new Error('Enter text to print.');
    const canvas=createCanvas(),measureCtx=canvas.getContext('2d');measureCtx.font=fontCSS(data.font);
    const lines=linesFor(data.value,s=>measureCtx.measureText(s).width);
    const metrics=lines.map(s=>measureCtx.measureText(s));
    const pad=20;
    const width=Math.ceil(Math.max(1,...metrics.map(m=>Math.max(m.width,(m.actualBoundingBoxLeft||0)+(m.actualBoundingBoxRight||0))))+pad*2);
    const height=Math.ceil(lines.length*LINE_HEIGHT+pad*2);
    const scale=Math.min(1,MAX_CANVAS/Math.max(width,height));
    canvas.width=Math.max(1,Math.ceil(width*scale));canvas.height=Math.max(1,Math.ceil(height*scale));
    const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.font=fontCSS(data.font);ctx.fillStyle=COLORS[data.color][1];ctx.textAlign='center';ctx.textBaseline='middle';
    lines.forEach((line,i)=>ctx.fillText(line,width/2,pad+LINE_HEIGHT*(i+.5)));
    // Crop transparent margins using the same alpha threshold used for uploads.
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    let left=canvas.width,top=canvas.height,right=-1,bottom=-1;
    for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(pixels[(y*canvas.width+x)*4+3]>12){left=Math.min(x,left);right=Math.max(right,x);top=Math.min(y,top);bottom=Math.max(y,bottom);}
    if(right<0){throw new Error('Text does not contain printable characters.');}
    left=Math.max(0,left-2);top=Math.max(0,top-2);right=Math.min(canvas.width-1,right+2);bottom=Math.min(canvas.height-1,bottom+2);
    const cropped=createCanvas();cropped.width=right-left+1;cropped.height=bottom-top+1;
    cropped.getContext('2d').drawImage(canvas,left,top,cropped.width,cropped.height,0,0,cropped.width,cropped.height);
    return cropped;
  }
  const label=data=>'Text: '+normalize(data).value.replace(/\s+/g,' ').slice(0,48);
  return Object.freeze({FONTS,COLORS,MAX_LENGTH,normalize,fontCSS,linesFor,render,label});
});
