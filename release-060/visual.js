// Visual-only helpers. No original sprites or dialogue included.
export function numberedFrames(names,prefix){
 const p=prefix.toLowerCase();
 return [...names].filter(k=>k.startsWith(p)&&/^\d+$/.test(k.slice(p.length))).sort((a,b)=>Number(a.slice(p.length))-Number(b.slice(p.length))||a.localeCompare(b));
}
export function chooseFrame(frames,elapsed,step=6,loop=true){
 if(!frames.length)return null;
 const i=Math.max(0,Math.floor(elapsed/Math.max(1,step)));
 return frames[loop?i%frames.length:Math.min(i,frames.length-1)];
}
export function wrapText(text,measure,maxWidth){
 const lines=[];
 for(const paragraph of String(text).split('\n')){
  let line='';
  for(const word of paragraph.split(/\s+/).filter(Boolean)){
   if(line&&measure(line+' '+word)>maxWidth){lines.push(line);line='';}
   if(measure(word)>maxWidth){
    if(line){lines.push(line);line='';}
    for(const ch of Array.from(word)){if(line&&measure(line+ch)>maxWidth){lines.push(line);line='';}line+=ch;}
   }else line+=(line?' ':'')+word;
  }
  lines.push(line);
 }
 return lines;
}
export function splitSubtitle(text,measure,width=216,maxLines=4){
 const lines=wrapText(text,measure,width),pages=[];
 for(let i=0;i<lines.length;i+=maxLines)pages.push(lines.slice(i,i+maxLines).join('\n'));
 return pages.length?pages:[''];
}
export function roundBox(ctx,x,y,w,h,r=5){
 ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();
}
