// Stable approximation of the original bridge. Preserve the mapped gap, if any.
export function bridgeSegments(e,room){
 if(!['bridge','bridgefixed'].includes(String(e.name).toLowerCase())||!Number.isFinite(e.x)||!Number.isFinite(e.y))return [];
 const width=Number(e.width)||32, start=Math.max(0,e.x),end=Math.min(room.width,e.x+width),y=e.y;
 if(end<=start||y<0||y>room.height)return [];
 const gap=(e.nodes||[]).map(n=>Number(n.x)).filter(Number.isFinite);
 const intervals=String(e.name).toLowerCase()==='bridge'&&gap.length===2&&gap[0]<gap[1]?[[start,Math.min(end,gap[0])],[Math.max(start,gap[1]),end]]:[[start,end]];
 return intervals.filter(([a,b])=>b>a).map(([a,b])=>({x:a,y,width:b-a}));
}
// Explicit assistance only: no guessing a room from a fall or an arbitrary edge.
export function nextAssistedRoom(rooms,index,chapter){
 if(chapter===0){const order=['-1','0','1','2','3'];const clean=r=>String(r.name).replace(/^lvl_/i,'');const n=order.indexOf(clean(rooms[index]));if(n>=0){for(const id of order.slice(n+1)){const j=rooms.findIndex(r=>clean(r)===id);if(j>=0)return j;}return null;}}
 // The map's own room order is used for optional manual assistance, not for normal gameplay.
 return index+1<rooms.length?index+1:null;
}
