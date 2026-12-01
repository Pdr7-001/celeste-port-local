// Geometry-only room connectivity. Never invent exits or award progress.
import {safePosition,findSpawn} from './safety.js';
const dirs=[[1,0],[-1,0],[0,-1],[0,1]];
function edgeRange(a,b,dx,dy){
 if(dx===1&&a.x+a.width!==b.x||dx===-1&&a.x!==b.x+b.width||dy===1&&a.y+a.height!==b.y||dy===-1&&a.y!==b.y+b.height)return null;
 const horizontal=dx!==0,lo=horizontal?Math.max(a.y,b.y):Math.max(a.x,b.x);
 const hi=horizontal?Math.min(a.y+a.height,b.y+b.height)-10:Math.min(a.x+a.width,b.x+b.width)-6;
 return hi>=lo?[Math.ceil(lo),Math.floor(hi)]:null;
}
function pair(a,b,dx,dy,along){
 let ax,ay,bx,by;
 if(dx){ax=dx>0?a.width-6:0;bx=dx>0?0:b.width-6;ay=along-a.y;by=along-b.y;}
 else{ay=dy>0?a.height-10:0;by=dy>0?0:b.height-10;ax=along-a.x;bx=along-b.x;}
 if(!safePosition(a,ax,ay)||!safePosition(b,bx,by))return null;
 return {tx:b.x+bx+3,ty:b.y+by+5};
}
export function findEdgeExit(rooms,index,x,y,dx,dy,tolerance=2){
 const a=rooms[index];if(!a||Math.abs(dx)+Math.abs(dy)!==1)return null;
 const along=dx?a.y+y:a.x+x,near=Math.round(along);
 let best=null;
 for(let j=0;j<rooms.length;j++){
  if(j===index)continue;const b=rooms[j],range=edgeRange(a,b,dx,dy);if(!range)continue;
  for(let t=Math.max(range[0],near-tolerance);t<=Math.min(range[1],near+tolerance);t++){
   const distance=Math.abs(t-along);if(distance>tolerance+.5)continue;
   const p=pair(a,b,dx,dy,t);if(p&&(!best||distance<best.distance))best={index:j,...p,distance};
  }
 }
 return best;
}
export function firstAccessibleRoom(rooms,preferred=0){
 if(rooms[preferred]&&findSpawn(rooms[preferred]))return preferred;
 return rooms.findIndex(r=>!!findSpawn(r));
}
export function inspectRooms(rooms,start=0){
 const playable=rooms.map(r=>!!findSpawn(r)),links=rooms.map(()=>[]);
 for(let i=0;i<rooms.length;i++)for(let j=0;j<rooms.length;j++){
  if(i===j||!playable[i]||!playable[j])continue;
  for(const [dx,dy] of dirs){const range=edgeRange(rooms[i],rooms[j],dx,dy);if(!range)continue;
   for(let t=range[0];t<=range[1];t++){if(pair(rooms[i],rooms[j],dx,dy,t)){links[i].push(j);break;}}
  }
 }
 const reached=new Set(),queue=[];if(playable[start]){reached.add(start);queue.push(start);}
 for(let k=0;k<queue.length;k++)for(const j of links[queue[k]])if(!reached.has(j)){reached.add(j);queue.push(j);}
 return {total:rooms.length,accessible:playable.filter(Boolean).length,unreachable:rooms.filter((r,i)=>playable[i]&&!reached.has(i)).map(r=>r.name),blocked:rooms.filter((r,i)=>!playable[i]).map(r=>r.name),reachable:reached.size};
}
