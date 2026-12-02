import {numberedFrames,chooseFrame} from './visual.js';
import {findHeadAnchor} from './hair.js';
import {frameIndices,berryFrame as pickBerryFrame} from './berry.js';
// Format readers; artwork is never bundled and is read from the selected local folder.
export function decodeTexture(buffer){
 const d=new DataView(buffer),w=d.getInt32(0,true),h=d.getInt32(4,true),alpha=d.getUint8(8)!==0;
 if(w<1||h<1||w*h>16777216)throw Error('Dimensão de textura inválida');
 const out=new Uint8ClampedArray(w*h*4);let p=9,i=0;
 const b=()=>{if(p>=d.byteLength)throw Error('Textura truncada');return d.getUint8(p++);};
 while(i<w*h){const n=b(),a=alpha?b():255;if(!n||i+n>w*h)throw Error('RLE de textura inválido');let r=0,g=0,bl=0;if(a){bl=b();g=b();r=b();if(a!==255){r=Math.min(255,Math.round(r*255/a));g=Math.min(255,Math.round(g*255/a));bl=Math.min(255,Math.round(bl*255/a));}}for(let k=0;k<n;k++,i++){const q=i*4;out[q]=r;out[q+1]=g;out[q+2]=bl;out[q+3]=a;}}
 if(p!==d.byteLength)throw Error('Dados extras na textura');return {w,h,out};
}
export function decodeMeta(buffer){
 const d=new DataView(buffer);let p=0;const take=(n,f)=>{if(p+n>d.byteLength)throw Error('Atlas truncado');const r=f(p);p+=n;return r;};const b=()=>take(1,i=>d.getUint8(i)),s=()=>take(2,i=>d.getInt16(i,true)),i32=()=>take(4,i=>d.getInt32(i,true));
 const str=()=>{let n=0;for(let k=0;k<5;k++){const v=b();n+=(v&127)*2**(7*k);if(!(v&128)){if(n>1048576)throw Error('Nome inválido');return take(n,i=>new TextDecoder().decode(new Uint8Array(buffer,i,n))).replace(/\\/g,'/');}}throw Error('String inválida');};
 i32();str();i32();const pages=s(),entries=new Map();if(pages<0||pages>512)throw Error('Quantidade de páginas inválida');
 for(let i=0;i<pages;i++){const page=str(),count=s();if(count<0)throw Error('Quantidade de sprites inválida');for(let j=0;j<count;j++){const name=str(),[x,y,w,h,ox,oy,fw,fh]=Array.from({length:8},s);if(w<0||h<0||x<0||y<0)throw Error('Sprite inválido');entries.set(name.toLowerCase(),{page,x,y,w,h,ox:-ox,oy:-oy,fw,fh});}}
 if(p<d.byteLength&&str()==='LINKS'){const n=s();for(let i=0;i<n;i++){const a=str().toLowerCase(),b=str().toLowerCase();if(entries.has(b))entries.set(a,entries.get(b));}}return entries;
}
export function tileRules(text){
 const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))throw Error('XML de tiles inválido');const rules=new Map();
 for(const el of doc.querySelectorAll('Tileset')){const id=el.getAttribute('id'),path=el.getAttribute('path');if(!id||!path)continue;const sets=[...el.querySelectorAll('set')].map(s=>({mask:(s.getAttribute('mask')||'').replace(/-/g,''),coords:(s.getAttribute('tiles')||'').split(';').map(c=>c.split(',').map(Number)).filter(c=>c.length===2&&c.every(Number.isFinite))})).filter(s=>s.coords.length);rules.set(id,{path:path.startsWith('tilesets/')?path:'tilesets/'+path,copy:el.getAttribute('copy'),ignore:el.getAttribute('ignores')||'',sets});}
 for(const r of rules.values()){let base=r.copy,seen=new Set();while(base&&rules.has(base)&&!seen.has(base)){seen.add(base);const b=rules.get(base);r.sets.push(...b.sets.filter(s=>!r.sets.some(t=>t.mask===s.mask)));base=b.copy;}}return rules;
}
export function chooseTile(grid,x,y,rule){const id=grid[y][x],same=(a,b)=>{const c=grid[b]?.[a];return c===undefined|| (c!=='0'&&c!==' '&&!rule.ignore.includes(c)&&(!rule.ignore.includes('*')||c===id));};let bits='';for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)bits+=same(x+i,y+j)?'1':'0';const full=bits==='111111111';let s=full&&(!same(x-2,y)||!same(x+2,y)||!same(x,y-2)||!same(x,y+2))?rule.sets.find(s=>s.mask==='padding'):null;s ||= full?rule.sets.find(s=>s.mask==='center'):null;s ||=rule.sets.find(s=>s.mask.length===9&&[...s.mask].every((c,i)=>c==='x'||c===bits[i]));s ||=rule.sets.find(s=>s.mask==='center')||rule.sets[0];if(!s)return [0,0];return s.coords[((x*73856093^y*19349663)>>>0)%s.coords.length];}
export async function loadArt(files,log){
 const index=new Map();for(const f of files){const path=f.webkitRelativePath.replace(/\\/g,'/');const i=path.toLowerCase().indexOf('content/');if(i>=0)index.set(path.slice(i).toLowerCase(),f);}
 const meta=[...index].find(([p])=>p.endsWith('/gameplay.meta'));if(!meta)throw Error('Gameplay.meta não encontrado');
 const [path,file]=meta,base=path.slice(0,path.lastIndexOf('/')+1),entries=decodeMeta(await file.arrayBuffer());const pages=new Map();
 const relevant=[...entries].filter(([n])=>/^(characters\/|tilesets\/|objects\/|collectables\/|decals\/)/.test(n));
 const pageNames=new Set(relevant.map(([,e])=>e.page));for(const page of pageNames){const f=index.get(base+page.toLowerCase()+'.data');if(!f)continue;try{const {w,h,out}=decodeTexture(await f.arrayBuffer());const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').putImageData(new ImageData(out,w,h),0,0);pages.set(page,c);}catch(e){log('Página '+page+': '+e.message);}}
 const usable=new Map(relevant.filter(([,e])=>pages.has(e.page)));if(!usable.size)throw Error('Nenhuma página de Gameplay decodificada');
 const xml=async name=>{const f=index.get('content/graphics/'+name+'.xml');return f?tileRules(await f.text()):new Map();};const safeXML=async name=>{try{return await xml(name);}catch(e){log('Tileset '+name+': '+e.message);return new Map();}};const fg=await safeXML('foregroundtiles'),bg=await safeXML('backgroundtiles');
 const cache=new Map();const frames=prefix=>{prefix=prefix.toLowerCase();if(!cache.has(prefix))cache.set(prefix,numberedFrames(usable.keys(),prefix));return cache.get(prefix);};
 function sprite(ctx,name,x,y,flip=false,anchor='feet'){const e=usable.get(name.toLowerCase());if(!e||!e.w||!e.h)return false;const page=pages.get(e.page);if(e.x+e.w>page.width||e.y+e.h>page.height)return false;ctx.save();ctx.translate(Math.round(x),Math.round(y));if(flip)ctx.scale(-1,1);const ax=anchor==='feet'?e.fw/2:anchor==='center'?e.fw/2:0,ay=anchor==='feet'?e.fh:anchor==='center'?e.fh/2:0;ctx.drawImage(page,e.x,e.y,e.w,e.h,Math.round(e.ox-ax),Math.round(e.oy-ay),e.w,e.h);ctx.restore();return true;}
 const hairNames=[...usable.keys()].filter(n=>/^characters\/player\/hair(?:\d+)?$/.test(n)||/^characters\/player\/hair\/(?:hair|segment|node|idle)(?:\d+)?$/.test(n));const hairName=hairNames.find(n=>n==='characters/player/hair00')||hairNames.find(n=>n==='characters/player/hair')||hairNames[0];
 const hairCache=new Map();
 function hairSegment(ctx,x,y,r,color){if(!hairName)return false;const e=usable.get(hairName),page=pages.get(e.page);if(!e.w||!e.h||e.w>32||e.h>32||e.x+e.w>page.width||e.y+e.h>page.height)return false;
  if(!hairCache.has(color)){const c=document.createElement('canvas');c.width=e.w;c.height=e.h;const g=c.getContext('2d');g.drawImage(page,e.x,e.y,e.w,e.h,0,0,e.w,e.h);g.globalCompositeOperation='source-in';g.fillStyle=color;g.fillRect(0,0,e.w,e.h);hairCache.set(color,c);}
  const c=hairCache.get(color),w=Math.max(2,Math.round(r*2)),h=Math.max(2,Math.round(w*c.height/c.width));ctx.drawImage(c,Math.round(x-w/2),Math.round(y-h/2),w,h);return true;
 }
 const metricsCache=new Map();
 function spriteMetrics(name){const key=String(name).toLowerCase();if(metricsCache.has(key))return metricsCache.get(key);const e=usable.get(key);if(!e)return null;const top=e.oy-e.fh,left=e.ox-e.fw/2;const metrics={top,width:e.w,height:e.h};const page=pages.get(e.page);if(e.w>0&&e.h>0&&e.w<=128&&e.h<=128&&e.x+e.w<=page.width&&e.y+e.h<=page.height){try{const pixels=page.getContext('2d').getImageData(e.x,e.y,e.w,e.h).data;metrics.head=findHeadAnchor(pixels,e.w,e.h,left,top);}catch{}}metricsCache.set(key,metrics);return metrics;}
 function sequence(prefixes,elapsed,step=6,loop=true){for(const p of prefixes){const f=chooseFrame(frames(p),elapsed,step,loop);if(f)return f;if(usable.has(p.toLowerCase()))return p.toLowerCase();}return null;}
 function animated(ctx,prefixes,x,y,elapsed,step=6,flip=false,anchor='center',loop=true){const f=sequence(prefixes,elapsed,step,loop);return !!f&&sprite(ctx,f,x,y,flip,anchor);}
 // Portraits are optional, and decoded from the user's local atlas only.
 const portraits=new Map(),portraitPages=new Map();
 const portraitMeta=[...index].find(([p])=>p.endsWith('/portraits.meta'));
 if(portraitMeta){try{const [pp,pf]=portraitMeta,base=pp.slice(0,pp.lastIndexOf('/')+1),all=decodeMeta(await pf.arrayBuffer());for(const page of new Set([...all.values()].map(e=>e.page))){const f=index.get(base+page.toLowerCase()+'.data');if(!f)continue;try{const {w,h,out}=decodeTexture(await f.arrayBuffer());const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').putImageData(new ImageData(out,w,h),0,0);portraitPages.set(page,c);}catch(e){log('Retratos '+page+': '+e.message);}}for(const [n,e] of all)if(portraitPages.has(e.page))portraits.set(n,e);}catch(e){log('Retratos: '+e.message);}}
 const portraitCache=new Map();
 function portrait(ctx,person,expression,x,y,w,h,elapsed=0){const id=String(person||'').toLowerCase(),expr=String(expression||'normal').toLowerCase();const aliases={player:['madeline','player'],madeline:['madeline','player'],granny:['granny','oldlady'],oldlady:['oldlady','granny'],evil:['badeline','evil'],badeline:['badeline','evil']};const ids=aliases[id]||[id];if(!id)return false;const key=id+'/'+expr;
 if(!portraitCache.has(key)){const names=[...portraits.keys()];const candidates=ids.flatMap(n=>[n+'/'+expr,'portraits/'+n+'/'+expr,n+'/normal','portraits/'+n+'/normal',n+'/idle']);let found=[];for(const p of candidates){found=numberedFrames(names,p);if(!found.length&&portraits.has(p))found=[p];if(found.length)break;}if(!found.length)found=names.filter(n=>ids.some(i=>n.startsWith(i+'/')||n.startsWith('portraits/'+i+'/'))).slice(0,1);portraitCache.set(key,found);}
 const e=portraits.get(chooseFrame(portraitCache.get(key),elapsed,10,true));if(!e||!e.w||!e.h)return false;const page=portraitPages.get(e.page);if(e.x+e.w>page.width||e.y+e.h>page.height)return false;const scale=Math.min(w/e.w,h/e.h),dw=Math.max(1,Math.round(e.w*scale)),dh=Math.max(1,Math.round(e.h*scale));ctx.drawImage(page,e.x,e.y,e.w,e.h,Math.round(x+(w-dw)/2),Math.round(y+h-dh),dw,dh);return true;}
 // The normal atlas sequence contains other states; use only idle/flap.
 const berryBase='collectables/strawberry/';
 const berrySequences={normal:{list:frames(berryBase+'normal').slice(0,7),delay:7},winged:{list:frames(berryBase+'wings'),delay:6}};
 const config=index.get('content/graphics/sprites.xml');
 if(config&&config.size<8*1024*1024){try{
  const doc=new DOMParser().parseFromString(await config.text(),'application/xml');
  if(doc.querySelector('parsererror'))throw Error('Sprites.xml inválido');
  const node=[...doc.querySelectorAll('*')].find(n=>n.localName.toLowerCase()==='strawberry'&&n.hasAttribute('path'));
  if(node){
   const base=node.getAttribute('path').replace(/\\/g,'/').replace(/\/?$/,'/').toLowerCase();
   for(const [kind,ids,texture] of [['normal',['idle','noflash'],'normal'],['winged',['flap','winged'],'wings']]){
    const anim=ids.map(id=>[...node.children].find(n=>/^(loop|anim)$/i.test(n.localName)&&n.getAttribute('id')?.toLowerCase()===id)).find(Boolean);
    if(!anim)continue;
    const path=(anim.getAttribute('path')||texture).replace(/\\/g,'/').toLowerCase(),prefix=path.startsWith('collectables/')?path:base+path;
    // A winged sequence must not accidentally resolve to the ordinary body frames.
    if(kind==='winged'&&!/(?:wing|flap)/i.test(prefix))continue;
    const all=frames(prefix),indices=frameIndices(anim.getAttribute('frames'),all.length);
    if(!indices.length)continue;
    const delay=Number(anim.getAttribute('delay')||node.getAttribute('delay')||0.1);
    berrySequences[kind]={list:indices.map(i=>all[i]),delay:Number.isFinite(delay)&&delay>0?Math.max(1,Math.round(delay*60)):6};
   }
  }
 }catch(e){log('Animações de morango: '+e.message);}}
 function berryFrame(winged,ticks,reduced){const seq=berrySequences[winged?'winged':'normal'];return pickBerryFrame(seq.list,ticks,seq.delay,reduced);}
 log('Morangos: '+berrySequences.normal.list.length+' frames normais; '+berrySequences.winged.list.length+' frames alados.');
 function tile(ctx,grid,x,y,rules){const r=rules.get(grid[y][x]);if(!r)return false;const e=usable.get(r.path.toLowerCase());if(!e)return false;const [tx,ty]=chooseTile(grid,x,y,r);if(tx<0||ty<0||tx*8+8>e.w||ty*8+8>e.h||e.x+e.w>pages.get(e.page).width||e.y+e.h>pages.get(e.page).height)return false;ctx.drawImage(pages.get(e.page),e.x+tx*8,e.y+ty*8,8,8,x*8,y*8,8,8);return true;}
 log(`Atlas: ${usable.size} sprites em ${pages.size} páginas; ${fg.size} tilesets FG, ${bg.size} BG.`);return {sprite,tile,fg,bg,frames,usable,sequence,animated,portrait,portraitCount:portraits.size,hairSegment,spriteMetrics,hasHairTexture:!!hairName,berryFrame};
}
