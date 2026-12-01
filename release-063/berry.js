// Strawberry display states; no original game artwork is distributed.
export function isBerry(e){return /^(?:strawberry|wingedstrawberry|strawberrywinged)$/i.test(String(e?.name||''));}
export function isWinged(e){return /^(?:wingedstrawberry|strawberrywinged)$/i.test(String(e?.name||''))||[e?.winged,e?.wings].some(v=>v===true||v===1||/^(true|1)$/i.test(String(v)));}
export function berryPosition(e,ticks,reduced=false){
 const phase=ticks+Math.floor(e.x*0.7+e.y*0.3);
 return {x:e.x,y:e.y+(reduced?0:Math.round(Math.sin(phase/18)*(isWinged(e)?2:1))),phase};
}
export function frameIndices(spec,max){
 if(!Number.isInteger(max)||max<1||max>2000)return [];
 if(spec==null||!String(spec).trim())return Array.from({length:max},(_,i)=>i);
 const out=[];
 for(const part of String(spec).trim().split(/\s*,\s*/)){
  const m=/^(\d+)(?:-(\d+))?$/.exec(part);if(!m)return [];
  const a=Number(m[1]),b=m[2]===undefined?a:Number(m[2]);
  if(a>=max||b>=max||Math.abs(a-b)>max)return [];
  const step=a<=b?1:-1;for(let i=a;;i+=step){out.push(i);if(out.length>2000)return [];if(i===b)break;}
 }
 return out;
}
export function berryFrame(sequence,ticks,delay=6,reduced=false){
 if(!sequence.length)return null;
 const t=Math.max(0,Math.floor(ticks/Math.max(1,delay)));
 return sequence[reduced?0:t%sequence.length];
}
function fallback(ctx,x,y,winged,phase,reduced){
 ctx.save();ctx.translate(Math.round(x),Math.round(y));
 if(winged){
  const up=reduced||Math.floor(phase/7)%2===0;
  for(const side of [-1,1]){ctx.save();ctx.scale(side,1);ctx.fillStyle='#596378';ctx.fillRect(3,up?-6:-2,5,4);ctx.fillRect(6,up?-8:0,3,3);ctx.fillStyle='#f6f3ff';ctx.fillRect(3,up?-5:-1,4,3);ctx.fillRect(6,up?-7:0,2,3);ctx.restore();}
 }
 ctx.fillStyle='#7c263b';ctx.fillRect(-4,-2,8,5);ctx.fillRect(-3,3,6,1);
 ctx.fillStyle='#ef5570';ctx.fillRect(-3,-2,6,5);ctx.fillRect(-2,3,4,1);
 ctx.fillStyle='#ffe2a0';ctx.fillRect(-2,0,1,1);ctx.fillRect(1,1,1,1);
 ctx.fillStyle='#81cc87';ctx.fillRect(-3,-3,6,1);ctx.fillRect(-1,-4,2,2);
 ctx.restore();
}
export function drawBerry(ctx,art,e,ticks,reduced=false){
 const {x,y,phase}=berryPosition(e,ticks,reduced),winged=isWinged(e);
 const frame=art?.berryFrame?.(winged,phase,reduced);
 if(frame&&art.sprite(ctx,frame,x,y,false,'center'))return;
 // If the correct winged texture is absent, never draw an ordinary berry in its place.
 fallback(ctx,x,y,winged,phase,reduced);
}
