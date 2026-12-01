// Validate positions against actual room dimensions (not padded tile grid).
export function insideRoom(room,x,y){return Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&y>=0&&x+6<=room.width&&y+10<=room.height;}
export function clearPosition(room,x,y){
 if(!insideRoom(room,x,y))return false;
 for(let j=Math.floor(y/8);j<=Math.floor((y+9.999)/8);j++)for(let i=Math.floor(x/8);i<=Math.floor((x+5.999)/8);i++)if(room.tiles?.[j]?.[i])return false;
 return true;
}
export function hazardBox(e){const n=String(e.name).toLowerCase(),w=Number(e.width)||8,h=Number(e.height)||8;if(n.includes('spikesup'))return [e.x,e.y-3,w,3];if(n.includes('spikesdown'))return [e.x,e.y,w,3];if(n.includes('spikesleft'))return [e.x-3,e.y,3,h];if(n.includes('spikesright'))return [e.x,e.y,3,h];if(n==='spinner')return [e.x-5,e.y-5,10,10];return null;}
export const intersects=(x,y,w,h,a,b,c,d)=>x<a+c&&x+w>a&&y<b+d&&y+h>b;
export function safePosition(room,x,y){return clearPosition(room,x,y)&&!(room.entities||[]).some(e=>{const box=hazardBox(e);return box&&intersects(x,y,6,10,...box);});}
export function findPosition(room,x,y,radius=16){for(let k=0;k<=radius;k+=2)for(let j=-k;j<=k;j+=2)for(let i=-k;i<=k;i+=2){if(Math.max(Math.abs(i),Math.abs(j))===k&&safePosition(room,x+i,y+j))return [x+i,y+j];}return null;}
export function findSpawn(room){
 const e=(room.entities||[]).find(e=>e.name==='player'&&Number.isFinite(e.x)&&Number.isFinite(e.y));
 if(e){const p=findPosition(room,e.x-3,e.y-10);if(p)return p;}
 // Missing or obstructed spawn: prefer a standing position, never a hazardous one.
 let first=null;
 for(let y=0;y+10<=room.height;y+=2)for(let x=0;x+6<=room.width;x+=4){
  if(!safePosition(room,x,y))continue;
  first??=[x,y];
  if(y+11<=room.height&&!clearPosition(room,x,y+1))return [x,y];
 }
 return first;
}
export function checkpointPosition(room,spawn,pos,grounded){return grounded&&safePosition(room,...pos)?pos:[...spawn];}
