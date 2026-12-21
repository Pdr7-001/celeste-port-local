import {resource} from './manifest.js';
const $=id=>document.getElementById(id),canvas=$('board'),ctx=canvas.getContext('2d');
const url=new URL(resource.path,location.href),cacheName='nexus-circuit-v1';let levels=[],level=0,pos,cells,remaining,moves,won=false,held=false;
const update=(n,kind)=>{$('progress').max=resource.bytes;$('progress').value=n;$('status').textContent=(kind==='cache'?'Cache local: ':'Rede: ')+n+' / '+resource.bytes+' bytes · '+Math.floor(n/resource.bytes*100)+'%';};
async function download(){
 let cache,resp,kind='rede';try{cache=await caches.open(cacheName);resp=await cache.match(url);if(resp)kind='cache';}catch{}
 if(!resp)resp=await fetch(url,{cache:'no-cache'});if(!resp.ok)throw Error('Falha HTTP '+resp.status);
 const reader=resp.body?.getReader(),chunks=[];let total=0;if(reader){while(true){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>resource.bytes){await reader.cancel();throw Error('Tamanho inesperado');}chunks.push(value);update(total,kind)}}else{const bytes=new Uint8Array(await resp.arrayBuffer());total=bytes.length;chunks.push(bytes);update(total,kind)}
 if(total!==resource.bytes)throw Error('Arquivo incompleto');
 const joined=new Uint8Array(total);let offset=0;for(const c of chunks){joined.set(c,offset);offset+=c.length;}
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',joined))).map(n=>n.toString(16).padStart(2,'0')).join('');
 if(hash!==resource.sha256){if(cache)await cache.delete(url);throw Error('Integridade inválida; tente novamente')}
 const data=JSON.parse(new TextDecoder().decode(joined));if(data.version!==resource.version||!Array.isArray(data.levels))throw Error('Pacote incompatível');
 if(cache&&kind!=='cache')try{await cache.put(url,new Response(joined,{headers:{'Content-Type':'application/json'}}))}catch{}
 $('loaded').textContent=(kind==='cache'?'Cache local':'Download automático')+' · '+total+' bytes verificados (SHA-256) · pacote pronto na memória';return data.levels;
}
function init(){cells=levels[level].map(r=>[...r]);remaining=0;moves=0;won=false;for(let y=0;y<cells.length;y++)for(let x=0;x<cells[y].length;x++){if(cells[y][x]==='S'){pos=[x,y];cells[y][x]='.'}if(cells[y][x]==='C')remaining++;}canvas.width=cells[0].length*40;canvas.height=cells.length*40;$('message').textContent='Setas, WASD ou controle.';draw()}
function draw(){ctx.fillStyle='#0c1121';ctx.fillRect(0,0,canvas.width,canvas.height);for(let y=0;y<cells.length;y++)for(let x=0;x<cells[y].length;x++){const c=cells[y][x],px=x*40,py=y*40;ctx.fillStyle=c==='#'?'#33405e':'#17233d';ctx.fillRect(px+1,py+1,38,38);if(c==='C'){ctx.fillStyle='#f7cf72';ctx.beginPath();ctx.arc(px+20,py+20,8,0,Math.PI*2);ctx.fill();}if(c==='E'){ctx.fillStyle=remaining?'#57647d':'#58dbb6';ctx.fillRect(px+7,py+7,26,26);ctx.fillStyle='#0b1321';ctx.fillRect(px+14,py+11,12,18)}}ctx.fillStyle='#a698ff';ctx.beginPath();ctx.arc(pos[0]*40+20,pos[1]*40+20,14,0,Math.PI*2);ctx.fill();$('level').textContent='Fase '+(level+1)+' / '+levels.length;$('energy').textContent='Núcleos restantes: '+remaining;$('moves').textContent='Passos: '+moves;}
const directions={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
function move(dir){if(won)return;const [dx,dy]=directions[dir],x=pos[0]+dx,y=pos[1]+dy,c=cells[y]?.[x];if(!c||c==='#')return;pos=[x,y];moves++;if(c==='C'){cells[y][x]='.';remaining--}if(c==='E'){if(remaining)$('message').textContent='Ainda faltam núcleos.';else if(level<levels.length-1){level++;init();$('message').textContent='Fase concluída!';return}else{won=true;$('message').textContent='Parabéns! Circuit completo.'}}draw()}
const keys={ArrowUp:'up',w:'up',ArrowDown:'down',s:'down',ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right'};
document.addEventListener('keydown',e=>{if($('game').hidden||!keys[e.key])return;e.preventDefault();move(keys[e.key])});document.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>move(b.dataset.key));$('restart').onclick=()=>init();
setInterval(()=>{if($('game').hidden)return;try{const p=Array.from(navigator.getGamepads?.()||[]).find(Boolean);if(!p)return;const x=p.axes[0]||0,y=p.axes[1]||0;const key=p.buttons[12]?.pressed||y<-.6?'up':p.buttons[13]?.pressed||y>.6?'down':p.buttons[14]?.pressed||x<-.6?'left':p.buttons[15]?.pressed||x>.6?'right':null;if(key&&!held)move(key);held=!!key}catch{}},110);
async function start(){ $('retry').hidden=true;$('status').textContent='Buscando pacote original…';try{levels=await download();$('loading').hidden=true;$('game').hidden=false;level=0;init();}catch(e){$('status').textContent='Erro: '+e.message;$('retry').hidden=false;}}
$('retry').onclick=start;start();
