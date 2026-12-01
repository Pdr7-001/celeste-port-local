// Local campaign metadata and save slots; no original game code or assets included.
export const chapters=[
 ['0-Intro.bin','Prólogo','A chegada'],['1-ForsakenCity.bin','Cidade Abandonada','Capítulo 1'],['2-OldSite.bin','Local Antigo','Capítulo 2'],['3-CelestialResort.bin','Resort Celestial','Capítulo 3'],['4-GoldenRidge.bin','Cordilheira Dourada','Capítulo 4'],['5-MirrorTemple.bin','Templo do Espelho','Capítulo 5'],['6-Reflection.bin','Reflexão','Capítulo 6'],['7-Summit.bin','O Cume','Capítulo 7'],['8-Epilogue.bin','Epílogo','Depois da subida'],['9-Core.bin','Núcleo','Capítulo 8'],['LostLevels.bin','Despedida','Capítulo 9']
].map(([file,title,subtitle])=>({file,title,subtitle}));
export const SAVE_KEY='celeste-port-local.campaign.v1';
export function chapterFiles(files){return chapters.map(c=>({...c,available:files.some(f=>f.name.toLowerCase()===c.file.toLowerCase())}));}
export function newSlot(name='Madeline'){return {name:String(name).trim().slice(0,24)||'Madeline',unlocked:0,completed:[],assisted:[],checkpoint:null,records:{},created:Date.now(),updated:Date.now()};}
const validChapter=i=>Number.isInteger(i)&&i>=0&&i<chapters.length;
const count=n=>Number.isFinite(n)?Math.max(0,Math.floor(n)):0;
export function readSlots(storage){try{
 const a=JSON.parse(storage.getItem(SAVE_KEY));if(!Array.isArray(a))return [null,null,null];
 return Array.from({length:3},(_,i)=>{
  const s=a[i];if(!s||typeof s.name!=='string'||!Number.isInteger(s.unlocked))return null;
  const unlocked=Math.max(0,Math.min(chapters.length-1,s.unlocked));
  const completed=Array.isArray(s.completed)?[...new Set(s.completed.filter(n=>validChapter(n)&&n<=unlocked))]:[];
  const assisted=Array.isArray(s.assisted)?[...new Set(s.assisted.filter(n=>validChapter(n)&&n<=unlocked))]:[];
  const records={};for(let n=0;n<=unlocked;n++){const r=s.records?.[n];if(!r||typeof r.room!=='string')continue;records[n]={chapter:n,room:r.room,pos:Array.isArray(r.pos)&&r.pos.length===2&&r.pos.every(Number.isFinite)?r.pos:null,collected:Array.isArray(r.collected)?r.collected.filter(x=>typeof x==='string'):[],berries:count(r.berries),deaths:count(r.deaths),roomAssisted:r.roomAssisted===true};}
  const c=s.checkpoint;const checkpoint=c&&validChapter(c.chapter)&&c.chapter<=unlocked&&records[c.chapter]?{chapter:c.chapter,room:records[c.chapter].room}:null;
  return {...newSlot(s.name),unlocked,completed,assisted,records,checkpoint,created:Number.isFinite(s.created)?s.created:Date.now(),updated:Number.isFinite(s.updated)?s.updated:Date.now()};
 });
}catch{return [null,null,null];}}
export function writeSlots(storage,slots){storage.setItem(SAVE_KEY,JSON.stringify(slots));}
export function finishChapter(slot,i,assisted=false){if(!Number.isInteger(i)||i<0||i>=chapters.length||i>slot.unlocked)throw Error('Capítulo bloqueado');const field=assisted?'assisted':'completed';slot[field]=[...new Set([...(slot[field]||[]),i])];slot.unlocked=Math.max(slot.unlocked,Math.min(i+1,chapters.length-1));slot.checkpoint=null;delete slot.records[i];slot.updated=Date.now();return slot;}
export function initialRoom(rooms,chapter){const clean=s=>String(s).replace(/^lvl_/i,'');if(chapter===0){const n=rooms.findIndex(r=>clean(r.name)==='-1');if(n>=0)return n;}const n=rooms.findIndex(r=>r.entities.some(e=>e.name==='player'));return n<0?0:n;}
export function completionTrigger(t){return /^(completeAreaTrigger|completeArea)$/i.test(t.name);}
export function prologueExit(room,chapter,dx,dy){return chapter===0&&String(room.name).replace(/^lvl_/i,'')==='3'&&dx===1&&dy===0;}
export function menuEdges(input,previous){const now={up:input[1]<0,down:input[1]>0,left:input[0]<0,right:input[0]>0,ok:!!input[2],back:!!input[3]};return {now,pressed:Object.fromEntries(Object.entries(now).map(([k,v])=>[k,v&&!previous?.[k]]))};}

// Resolve the bottom only after the player's entire collider has left the room.
// Use the real map bounds, not the rounded tile-grid dimensions.
export function bottomExit(rooms,index,x,y){
 const room=rooms[index];
 if(y<room.height)return null;
 const tx=room.x+x+3,ty=room.y+room.height+2;
 const target=rooms.findIndex((r,j)=>j!==index&&r.y===room.y+room.height&&tx-3>=r.x&&tx+3<=r.x+r.width&&ty>=r.y&&ty<r.y+r.height);
 return target<0?{kind:'void'}:{kind:'room',index:target,tx,ty};
}

// Continue from the chapter just completed, not the highest ever unlocked.
export function nextChapter(i,files){const n=i+1;return n<chapters.length&&files.some(f=>f.name.toLowerCase()===chapters[n].file.toLowerCase())?n:null;}
// Adjacent edges must actually touch, and the whole player collider must fit in the shared opening.
export function sharedExit(rooms,index,x,y,dx,dy){
 const a=rooms[index],cx=a.x+x+3,cy=a.y+y+5;
 const options=[];
 for(let j=0;j<rooms.length;j++){
  if(j===index)continue;const b=rooms[j];let tx=cx,ty=cy;
  if(dx===1&&b.x===a.x+a.width)tx=b.x+3;
  else if(dx===-1&&b.x+b.width===a.x)tx=b.x+b.width-3;
  else if(dy===-1&&b.y+b.height===a.y)ty=b.y+b.height-5;
  else continue;
  const px=tx-b.x-3,py=ty-b.y-5;
  if(px<0||py<0||px+6>b.width||py+10>b.height)continue;
  let blocked=false;
  if(b.tiles){for(let yy=Math.floor(py/8);yy<=Math.floor((py+9.999)/8);yy++)for(let xx=Math.floor(px/8);xx<=Math.floor((px+5.999)/8);xx++)if(b.tiles[yy]?.[xx])blocked=true;}
  if(!blocked)options.push({index:j,tx,ty});
 }
 return options[0]||null;
}
