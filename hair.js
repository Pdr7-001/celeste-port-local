// Compact pixel-art hair, anchored to the local body sprite.
export const hairColors={ready:'#ac3232',spent:'#44b7ed',double:'#ff6def',dash:'#fff5ed'};
export function hairColor(dashes,dashing){return dashing?hairColors.dash:dashes>=2?hairColors.double:dashes>0?hairColors.ready:hairColors.spent;}
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
// Locate the rear part of the head in the unflipped sprite. Use only its upper pixels.
export function findHeadAnchor(pixels,w,h,left,top){
 const red=[],solid=[];const end=Math.min(h,Math.max(3,Math.ceil(h*.43)));
 for(let y=0;y<end;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,[r,g,b,a]=[pixels[i],pixels[i+1],pixels[i+2],pixels[i+3]];
  if(a<150)continue;solid.push({x,y});if(r>=95&&r>g*1.35&&r>b*1.15)red.push({x,y});
 }
 const points=red.length>=2?red:solid;
 if(!points.length)return {x:-2,y:clamp(top+3,-15,-8)};
 const minY=Math.min(...points.map(p=>p.y)),upper=points.filter(p=>p.y<=minY+4);
 const minX=Math.min(...upper.map(p=>p.x)),maxX=Math.max(...upper.map(p=>p.x));
 return {x:clamp(left+minX+(maxX-minX)*.26,-6,1),y:clamp(top+minY+2,-16,-8)};
}
export function hairRoot(x,y,face,pose,metrics){
 const dir=face<0?-1:1;
 const offset=metrics?.head;
 const top=Number.isFinite(metrics?.top)?clamp(metrics.top,-18,-9):-13;
 return {x:x+dir*(offset?.x??-2),y:y+(offset?.y??top+2),feet:y};
}
export function updateHair(nodes,root,face,vx,vy,tick,reset=false,reduce=false){
 const dir=face<0?-1:1,ground=Number.isFinite(root.feet)?root.feet-4:root.y+7;
 const moving=clamp(Math.abs(vx)/105,0,1),rise=clamp(vy/145,-1,1);
 const dx=-dir*(.95+moving*.85)-clamp(vx/190,-.55,.55);
 const dy=clamp(1.55-moving*.9-rise*.8,.1,1.75);
 if(!nodes.length||reset||Math.hypot(nodes[0].x-root.x,nodes[0].y-root.y)>20){
  nodes.length=0;for(let i=0;i<5;i++)nodes.push({x:root.x+i*dx,y:Math.min(ground,root.y+i*dy)});
 }
 nodes[0].x=root.x;nodes[0].y=root.y;
 for(let i=1;i<nodes.length;i++){
  const p=nodes[i-1],n=nodes[i],wave=reduce?0:Math.sin(tick*.19-i*.8)*.24;
  n.x+=(p.x+dx-n.x)*(reduce?1:.50);
  n.y+=(p.y+dy+wave-n.y)*(reduce?1:.50);
  n.y=Math.min(ground,n.y);
  const a=n.x-p.x,b=n.y-p.y,l=Math.hypot(a,b);
  if(l>2.5){n.x=p.x+a*2.5/l;n.y=p.y+b*2.5/l;}
 }
 return nodes;
}
function pixelTuft(ctx,x,y,r,color){
 x=Math.round(x);y=Math.round(y);const d=Math.max(2,Math.round(r*2)),l=Math.round(x-d/2),t=Math.round(y-d/2);ctx.fillStyle=color;
 if(d<=3){ctx.fillRect(l,t,d,d);return;}
 ctx.fillRect(l+1,t,d-2,d);ctx.fillRect(l,t+1,d,d-2);
}
export function drawHair(ctx,art,nodes,color){
 if(!nodes.length)return;
 const radii=[2.5,2.35,2.05,1.65,1.25];
 ctx.save();ctx.imageSmoothingEnabled=false;
 for(let i=nodes.length-1;i>=0;i--){const p=nodes[i];pixelTuft(ctx,p.x,p.y,radii[i]+.45,'#422635');}
 for(let i=nodes.length-1;i>=0;i--){const p=nodes[i],r=radii[i];if(!art?.hairSegment?.(ctx,p.x,p.y,r,color))pixelTuft(ctx,p.x,p.y,r,color);}
 ctx.restore();
}
