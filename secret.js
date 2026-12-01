// Secret passages are defined by the map, not by a room-selection shortcut.
export function secretKind(e){const n=String(e?.name||'').toLowerCase();return ['fakewall','fakeblock','coverupwall'].includes(n)?'cover':n==='dashblock'?'dash':null;}
function bool(v,def=false){return v==null?def:v===true||v===1||/^(true|1)$/i.test(String(v));}
export function makeSecrets(room,index,collected){
 return room.entities.flatMap((e,i)=>{
  const kind=secretKind(e),x=Number(e.x),y=Number(e.y),w=Number(e.width)||8,h=Number(e.height)||8;
  if(!kind||![x,y,w,h].every(Number.isFinite)||w<=0||h<=0||w>room.width+32||h>room.height+32)return [];
  const key='secret:'+index+':'+i;
  const aligned=x%8===0&&y%8===0&&w%8===0&&h%8===0;
  const cells=[];
  for(let ty=Math.max(0,Math.floor(y/8));ty<Math.min(room.rows,Math.ceil((y+h)/8));ty++)for(let tx=Math.max(0,Math.floor(x/8));tx<Math.min(room.cols,Math.ceil((x+w)/8));tx++)cells.push([tx,ty]);
  const tile=String(e.tiletype??e.tileType??'3').charAt(0)||'3';
  return [{kind,key,x,y,w,h,cells,tile,solid:kind==='dash'&&aligned,canDash:bool(e.canDash??e.canDashBreak,true),permanent:bool(e.permanent,false),opened:kind==='dash'&&collected.has(key),alpha:1}];
 });
}
const hit=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
export function applySecretTiles(room,secrets,write){
 const active=new Set();for(const s of secrets)if(s.solid&&!s.opened)for(const [x,y] of s.cells)active.add(y*room.cols+x);
 for(const s of secrets)if(s.solid)for(const [x,y] of s.cells){const i=y*room.cols+x;write(i,room.tiles[y][x]||active.has(i)?1:0);}
}
export function breakSecrets(secrets,player,dx,dy,dashing,collected){
 if(!dashing||!dx&&!dy)return false;let changed=false;
 const length=6;
 const swept={x:player.x+Math.min(0,dx*length),y:player.y+Math.min(0,dy*length),w:player.w+Math.abs(dx*length),h:player.h+Math.abs(dy*length)};
 for(const s of secrets)if(s.kind==='dash'&&s.canDash&&!s.opened&&hit(swept,s)){s.opened=true;s.alpha=0;if(s.permanent)collected.add(s.key);changed=true;}
 return changed;
}
export function revealSecrets(secrets,player,reduced=false){
 for(const s of secrets)if(s.kind==='cover'){if(hit(player,s))s.opened=true;if(s.opened)s.alpha=Math.max(0,s.alpha-(reduced?1:.16));}
}
export function resetSecrets(secrets,collected,player){
 for(const s of secrets){s.opened=s.kind==='dash'&&collected.has(s.key);if(s.kind==='cover'&&hit(player,s))s.opened=true;s.alpha=s.opened?0:1;}
}
export function paintSecrets(ctx,art,room,secrets){
 for(const s of secrets){
  if(s.alpha<=0||s.kind==='dash'&&s.opened)continue;
  ctx.save();ctx.globalAlpha=s.alpha;ctx.beginPath();ctx.rect(s.x,s.y,s.w,s.h);ctx.clip();
  if(!s.grid){s.grid=room.fg.map(row=>row.slice());for(const [x,y] of s.cells)s.grid[y][x]=s.tile;}
  for(const [x,y] of s.cells){if(art?.tile(ctx,s.grid,x,y,art.fg))continue;ctx.fillStyle='#435774';ctx.fillRect(x*8,y*8,8,8);ctx.fillStyle='#526b87';if(!s.grid[y-1]?.[x]||s.grid[y-1][x]==='0')ctx.fillRect(x*8,y*8,8,1);}
  ctx.restore();
 }
}
