// Visual-only hair simulation; all game textures are supplied locally by the player.
export const hairColors={ready:'#ac3232',spent:'#44b7ed',double:'#ff6def',dash:'#fff5ed'};
export function hairColor(dashes,dashing){return dashing?hairColors.dash:dashes>=2?hairColors.double:dashes>0?hairColors.ready:hairColors.spent;}
export function hairRoot(x,y,face,pose,metrics){
 const dir=face<0?-1:1;
 const top=metrics&&Number.isFinite(metrics.top)?Math.max(-18,Math.min(-9,metrics.top)):-13;
 return {x:x-dir*(pose==='climb'||pose==='climbIdle'?2:1),y:y+top+3+(pose==='run'?1:0)};
}
export function updateHair(nodes,root,face,vx,vy,tick,reset=false,reduce=false){
 const dir=face<0?-1:1;
 if(!nodes.length||reset||Math.hypot(nodes[0].x-root.x,nodes[0].y-root.y)>30){
  nodes.length=0;for(let i=0;i<5;i++)nodes.push({x:root.x-dir*i*2,y:root.y+i*1.4});
 }
 nodes[0].x=root.x;nodes[0].y=root.y;
 for(let i=1;i<nodes.length;i++){
  const p=nodes[i-1],n=nodes[i],sway=reduce?0:Math.sin(tick*.18-i*.7)*.5;
  const dx=-dir*2.1-Math.max(-1.3,Math.min(1.3,vx/95)),dy=1.5-Math.max(-1.3,Math.min(1.3,vy/130))+sway;
  n.x+=(p.x+dx-n.x)*(reduce?1:.40);n.y+=(p.y+dy-n.y)*(reduce?1:.40);
  const a=n.x-p.x,b=n.y-p.y,l=Math.hypot(a,b);if(l>3.3){n.x=p.x+a*3.3/l;n.y=p.y+b*3.3/l;}
 }
 return nodes;
}
function pixelTuft(ctx,x,y,r,color){
 x=Math.round(x);y=Math.round(y);r=Math.max(1,Math.round(r));ctx.fillStyle=color;
 ctx.fillRect(x-r+1,y-r,r*2-1,r*2+1);ctx.fillRect(x-r,y-r+1,r*2+1,r*2-1);
}
export function drawHair(ctx,art,nodes,color){
 if(!nodes.length)return;
 ctx.save();ctx.imageSmoothingEnabled=false;
 for(let i=nodes.length-1;i>=0;i--){const p=nodes[i],r=i===0?3.4:Math.max(1.6,3.1-i*.35);pixelTuft(ctx,p.x,p.y,r+.65,'#30243b');}
 for(let i=nodes.length-1;i>=0;i--){const p=nodes[i],r=i===0?3.4:Math.max(1.6,3.1-i*.35);if(!art?.hairSegment?.(ctx,p.x,p.y,r,color))pixelTuft(ctx,p.x,p.y,r,color);}
 ctx.restore();
}
export function drawFringe(ctx,art,root,face,color){
 const x=root.x+(face<0?-1:1)*.5,y=root.y-1;
 ctx.save();ctx.imageSmoothingEnabled=false;if(!art?.hairSegment?.(ctx,x,y,2.7,color))pixelTuft(ctx,x,y,2,color);ctx.restore();
}
