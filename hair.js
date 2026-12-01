// Separate pixel-art hair layer, using head geometry measured from the user's local sprite.
export const hairColors={ready:'#ac3232',spent:'#44b7ed',double:'#ff6def',dash:'#fff5ed'};
export function hairColor(dashes,dashing){return dashing?hairColors.dash:dashes>=2?hairColors.double:dashes>0?hairColors.ready:hairColors.spent;}
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function findHeadAnchor(pixels,w,h,left,top){
 const skin=[],red=[],solid=[],end=Math.min(h,Math.max(4,Math.ceil(h*.46)));
 for(let y=0;y<end;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,[r,g,b,a]=[pixels[i],pixels[i+1],pixels[i+2],pixels[i+3]];
  if(a<150)continue;
  solid.push({x,y});
  if(r>=95&&r>g*1.35&&r>b*1.15)red.push({x,y});
  if(r>=145&&g>=85&&b>=45&&r>g*1.06&&g>b*1.05&&r-b>25&&g>r*.51)skin.push({x,y});
 }
 const points=skin.length>=2?skin:red.length>=2?red:solid;
 if(!points.length){const y=clamp(top+2,-16,-9);return {x:-2.5,y,capX:0,capTop:y-3,capWidth:8};}
 const minY=Math.min(...points.map(p=>p.y));
 const upper=points.filter(p=>p.y<=minY+3);
 const minX=Math.min(...upper.map(p=>p.x)),maxX=Math.max(...upper.map(p=>p.x));
 const faceTop=clamp(top+minY,-17,-8);
 const center=clamp(left+(minX+maxX)/2,-3,3);
 return {x:clamp(center-2.5,-6,1),y:faceTop+1,capX:center-.75,capTop:faceTop-3,capWidth:clamp(maxX-minX+4,7,10)};
}
export function hairRoot(x,y,face,pose,metrics){
 const dir=face<0?-1:1,head=metrics?.head;
 const top=Number.isFinite(metrics?.top)?clamp(metrics.top,-18,-9):-13;
 return {x:x+dir*(head?.x??-2.5),y:y+(head?.y??top+2),feet:y,capX:x+dir*(head?.capX??-.75),capTop:y+(head?.capTop??top-2),capWidth:head?.capWidth??8,dir};
}
export function updateHair(nodes,root,face,vx,vy,tick,reset=false,reduce=false){
 const dir=face<0?-1:1,ground=Number.isFinite(root.feet)?root.feet-4:root.y+8;
 const moving=clamp(Math.abs(vx)/105,0,1),fall=clamp(vy/145,-1,1);
 // A longer, fuller silhouette: hanging at rest, flowing backwards in motion.
 const dx=-dir*(1.65+moving*.8)-clamp(vx/190,-.5,.5);
 const dy=clamp(1.95-moving*1.35-fall*.75,-.3,2.15);
 if(nodes.length!==5||reset||Math.hypot(nodes[0].x-root.x,nodes[0].y-root.y)>20){
  nodes.length=0;for(let i=0;i<5;i++)nodes.push({x:root.x+i*dx,y:Math.min(ground,root.y+i*dy)});
 }
 nodes[0].x=root.x;nodes[0].y=root.y;
 for(let i=1;i<nodes.length;i++){
  const p=nodes[i-1],n=nodes[i],wave=reduce?0:Math.sin(tick*.19-i*.8)*.32;
  const trailing=i>=3?.35:0;
  n.x+=(p.x+dx-dir*trailing-n.x)*(reduce?1:.44);
  n.y+=(p.y+dy+wave+trailing-n.y)*(reduce?1:.44);
  n.y=Math.min(ground,n.y);
  const a=n.x-p.x,b=n.y-p.y,l=Math.hypot(a,b);
  if(l>3.1){n.x=p.x+a*3.1/l;n.y=p.y+b*3.1/l;}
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
 const radii=[3.7,3.45,3.05,2.45,1.75];
 ctx.save();ctx.imageSmoothingEnabled=false;
 for(let i=nodes.length-1;i>=0;i--){const p=nodes[i];pixelTuft(ctx,p.x,p.y,radii[i]+.45,'#422635');}
 for(let i=nodes.length-1;i>=0;i--){const p=nodes[i],r=radii[i];pixelTuft(ctx,p.x,p.y,r,color);art?.hairSegment?.(ctx,p.x,p.y,r,color);}
 ctx.restore();
}
// The head sprite is drawn between the back hair and this narrow crown.
// Only the upper edge of the head is covered; the face and eyes stay visible.
export function drawCrown(ctx,root,color){
 const w=clamp(Math.round(root.capWidth||8),7,10),x=Math.round(root.capX),y=Math.round(root.capTop),dir=root.dir<0?-1:1;
 ctx.save();ctx.translate(x,y);ctx.scale(dir,1);ctx.imageSmoothingEnabled=false;
 const l=-Math.floor(w/2);
 ctx.fillStyle='#422635';ctx.fillRect(l+2,0,w-3,1);ctx.fillRect(l+1,1,w-1,1);ctx.fillRect(l,2,w,2);
 ctx.fillStyle=color;ctx.fillRect(l+2,1,w-3,1);ctx.fillRect(l+1,2,w-2,2);
 // Rear lock wraps around the head, while the front edge stops at the brow.
 ctx.fillRect(l,3,3,2);ctx.fillRect(l+3,4,1,1);
 ctx.fillRect(l+w-2,3,1,1);
 ctx.restore();
}
