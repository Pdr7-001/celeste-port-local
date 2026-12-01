import {storeAssets,restoreAssets,clearAssets,validateAssets,gameAssets,exportSaves,importSaves} from './portable.js';
import {initPWA} from './pwa.js';
import {unpackZip} from './zip.js';
import {bridgeSegments,nextAssistedRoom} from './route.js';
import {safePosition,clearPosition,findPosition,findSpawn,checkpointPosition} from './safety.js';
import {loadDialog,npcInfo,dialoguePages,nearbyNPC} from './dialog.js';
import {createMenu} from './menu.js';
import {chapters,initialRoom,completionTrigger,prologueExit,menuEdges} from './campaign.js';
import {findEdgeExit,firstAccessibleRoom,inspectRooms} from './access.js';
import {decodeMap} from './map.js';
import {loadArt} from './art.js';
import {splitSubtitle,roundBox} from './visual.js';
import {isBerry,berryPosition,drawBerry} from './berry.js';
import {hairRoot,updateHair,drawHair,drawCrown,hairColor} from './hair.js';
import {selectPad,readPad,mergeInput,isDualSense,neutral} from './gamepad.js';
const $=id=>document.getElementById(id),log=s=>{$('log').textContent=($('log').textContent+s+'\n').slice(-24000);$('log').scrollTop=$('log').scrollHeight;};
const action=(id,fn)=>$(id).addEventListener('click',()=>Promise.resolve().then(fn).catch(e=>log('Erro: '+e.message)));
const canvas=$('screen'),ctx=canvas.getContext('2d'),keys=new Set();ctx.imageSmoothingEnabled=false;
let core;try{const response=await fetch('./core.wasm');if(!response.ok)throw Error('HTTP '+response.status);({instance:{exports:core}}=await WebAssembly.instantiate(await response.arrayBuffer()));}catch(e){$('menuNotice').textContent='Não foi possível iniciar WebAssembly: '+e.message;throw e;}
let map,room,ri=0,mapFiles=[],currentId='',spawn=[0,0],generation=0,artToken=0,art=null,cam=[0,0],ticks=0,deaths=0,berries=0,collected=new Set(),items=[],deathDelay=0,transitionDelay=0,trail=[],soundOn=false,audio=null,anim=0,layerBack=null,layerFront=null;
let pendingDrop=null,releaseAfterDeath=false,roomAssisted=false;
let dialogData=new Map(),dialog=null,dialogSeen=new Set(),talkHeld=false,confirmHeld=false,talkRequested=false,dialogRelease=false;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;let visualClock=0,visualLast=0,playerState='',playerSince=0;const playerHair=[];let lastHairTick=-1;
function closeDialog(){talkRequested=false;if(dialog){keys.clear();dialogRelease=true;}dialog=null;}
function dialogueTick(){
 const talking=keys.has('KeyE')||(activePad?.mapping==='standard'&&!!activePad.buttons?.[3]?.pressed);
 const confirm=!!padInput[2]||keys.has('Space')||keys.has('KeyC')||keys.has('Enter');
 const talkEdge=(talking&&!talkHeld)||talkRequested,confirmEdge=confirm&&!confirmHeld;
 talkRequested=false;talkHeld=talking;confirmHeld=confirm;
 if(mode==='menu'||mode==='loading'||paused||!document.hasFocus()||document.hidden)return;
 if(dialog){if(talkEdge||confirmEdge){const p=dialog.pages[dialog.index];if(!reducedMotion&&(visualClock-dialog.started)*0.045<Array.from(p.text).length){dialog.started=visualClock-100000;return;}if(++dialog.index>=dialog.pages.length)closeDialog();else{dialog.started=visualClock;beep(470,.04);}}return;}
 if(deathDelay||pendingDrop||releaseAfterDeath||dialogRelease)return;
 const npc=nearbyNPC(items,core.player_x()+3,core.player_y()+10,chapterIndex);if(!npc)return;
 const key=npc.info.keys.find(k=>dialogData.has(k)),seen=currentId+':'+room.name+':'+npc.e.id;
 const auto=mode==='campaign'&&chapterIndex===0&&npc.info.kind==='granny'&&key&&!dialogSeen.has(seen);
 if(!talkEdge&&!auto)return;
 const pages=key?dialoguePages(dialogData.get(key),dialogData,menu.slot?.name||'Madeline',npc.info.label):[];
 if(!pages.length)pages.push({speaker:npc.info.label,text:'Diálogo original ainda não associado a esta cena.'});
 ctx.save();ctx.font='9px sans-serif';const expanded=pages.flatMap(p=>splitSubtitle(p.text,t=>ctx.measureText(t).width,220,4).map(text=>({...p,text})));ctx.restore();dialogSeen.add(seen);dialog={pages:expanded,index:0,started:visualClock};beep(470,.06);
}
function drawDialogue(){
 const npc=nearbyNPC(items,core.player_x()+3,core.player_y()+10,chapterIndex);
 ctx.save();ctx.font='8px sans-serif';
 if(dialog){
  const page=dialog.pages[dialog.index],elapsed=Math.max(0,visualClock-dialog.started),count=reducedMotion?Infinity:Math.floor(elapsed*.045),chars=Array.from(page.text),complete=count>=chars.length;
  const y=94;ctx.fillStyle='#080e1b80';roundBox(ctx,7,y+3,306,78,6);ctx.fill();ctx.fillStyle='#19243af5';roundBox(ctx,7,y,306,78,6);ctx.fill();ctx.strokeStyle='#8ea4c7';ctx.lineWidth=1;ctx.stroke();ctx.fillStyle='#f3c3d9';ctx.fillRect(12,y+7,2,15);
  ctx.fillStyle='#2e3d59';roundBox(ctx,17,y+8,58,58,4);ctx.fill();
  if(!art?.portrait(ctx,page.person,page.expression,19,y+10,54,54,Math.floor(visualClock/16.67))){const prefix=({madeline:'characters/player/idle',player:'characters/player/idle',granny:'characters/oldlady/idle',oldlady:'characters/oldlady/idle',theo:'characters/theo/theo',oshiro:'characters/oshiro/oshiro',badeline:'characters/badeline/sleep',evil:'characters/badeline/sleep',bird:'characters/bird/idle'})[page.person];if(prefix){ctx.save();ctx.translate(46,y+62);ctx.scale(2,2);ctx.imageSmoothingEnabled=false;
    if(page.person==='madeline'||page.person==='player'){
     const f=art?.sequence([prefix],Math.floor(visualClock/150),1,true)||'characters/player/idle00';
     const root=hairRoot(0,0,1,'idle',art?.spriteMetrics(f)),nodes=[],color=hairColor(1,false);
     updateHair(nodes,root,1,0,0,Math.floor(visualClock/16.67),true,reducedMotion);
     drawHair(ctx,art,nodes,color);
     if(art?.sprite(ctx,f,0,0,false,'feet'))drawCrown(ctx,root,color);
     else{ctx.fillStyle='#ffd7b1';ctx.fillRect(-2,-10,5,5);ctx.fillStyle='#93c9ea';ctx.fillRect(-3,-5,6,4);ctx.fillStyle='#3c465c';ctx.fillRect(-3,-1,6,2);drawCrown(ctx,root,color);}
    }else art?.animated(ctx,[prefix],0,0,0,10,false,'feet');
    ctx.restore();}}
  ctx.fillStyle='#ffd3e5';ctx.font='bold 10px sans-serif';ctx.fillText(page.speaker||'Diálogo',82,y+16,218);
  ctx.fillStyle='#f4f6ff';ctx.font='9px sans-serif';let remaining=count;page.text.split('\n').forEach((line,i)=>{const c=Array.from(line);ctx.fillText(c.slice(0,Math.max(0,remaining)).join(''),82,y+30+i*11);remaining-=c.length+1;});
  ctx.fillStyle='#aebfd8';ctx.font='7px sans-serif';ctx.fillText(complete?'✕ / E · continuar':'✕ / E · mostrar texto',82,y+72);ctx.textAlign='right';ctx.fillText((dialog.index+1)+'/'+dialog.pages.length,304,y+72);
  if(complete){ctx.fillStyle='#f5c5dd';const bounce=reducedMotion?0:Math.round(Math.sin(visualClock/180));ctx.beginPath();ctx.moveTo(290,y+62+bounce);ctx.lineTo(296,y+62+bounce);ctx.lineTo(293,y+65+bounce);ctx.fill();}
 }else if(npc&&!deathDelay){ctx.fillStyle='#101827e8';roundBox(ctx,78,159,164,16,5);ctx.fill();ctx.fillStyle='#f5eaf5';ctx.textAlign='center';ctx.fillText('△ / E · conversar com '+npc.info.label,160,170,156);}
 ctx.restore();
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));const occupied=c=>c&&c!=='0'&&c!==' ';
function beep(f=330,d=.08,type='sine'){if(!soundOn||!audio)return;const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*.65,t+d);g.gain.setValueAtTime(.035,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+d);}
function demo(){generation++;$('maps').value='';let cols=40,rows=23;const tiles=Array.from({length:rows},(_,y)=>Array.from({length:cols},(_,x)=>+(y===22||x===0||x===39||(y===16&&x>8&&x<16)||(y===12&&x>20&&x<29))));map={name:'Treino original',rooms:[{name:'Treino',x:0,y:0,width:320,height:184,cols,rows,tiles,fg:tiles.map(r=>r.map(String)),bg:tiles.map(r=>r.map(()=> '0')),entities:[{name:'player',x:24,y:176},{name:'refill',x:112,y:112},{name:'strawberry',x:210,y:78},{name:'spikesUp',x:240,y:176,width:24}]}]};chooseMap('demo');}
function chooseMap(id,start=0){if(!map.rooms[start]||!findSpawn(map.rooms[start]))throw Error('Mapa sem ponto inicial seguro');closeDialog();dialogSeen.clear();pendingDrop=null;releaseAfterDeath=false;currentId=id;roomAssisted=false;collected.clear();berries=0;deaths=0;$('rooms').replaceChildren(...map.rooms.map((r,i)=>new Option(r.name,i)));$('rooms').disabled=false;loadRoom(start);}
function loadRoom(i,arrival,strict=false){
 const next=map.rooms[i];if(!next)throw Error('Sala inválida');
 const newSpawn=findSpawn(next);if(!newSpawn)throw Error('Sala sem espaço seguro');
 const start=arrival?(strict?(clearPosition(next,...arrival)?arrival:null):findPosition(next,...arrival)||newSpawn):newSpawn;
 if(!start)throw Error('Entrada bloqueada');
 // Validate first: a rejected transition must not mutate the active room/core.
 if(!core.configure(next.cols,next.rows)||!core.bounds(next.width,next.height))throw Error('Sala inválida');
 room=next;ri=i;spawn=newSpawn;closeDialog();$('rooms').value=String(i);
 room.tiles.forEach((row,y)=>row.forEach((v,x)=>core.tile(y*room.cols+x,v)));
 for(const e of room.entities)if(e.name.toLowerCase()==='jumpthru'&&Number.isFinite(e.x)&&Number.isFinite(e.y))core.platform(e.x,e.y,Number(e.width)||8);
 for(const e of room.entities)for(const seg of bridgeSegments(e,room))core.platform(seg.x,seg.y,seg.width);
 core.reset(...start);cam=[clamp(start[0]-160,0,Math.max(0,room.cols*8-320)),clamp(start[1]-90,0,Math.max(0,room.rows*8-180))];
 items=room.entities.filter(e=>Number.isFinite(e.x)&&Number.isFinite(e.y)).map((e,i)=>({...e,id:ri+':'+i,cooldown:0}));trail=[];playerHair.length=0;lastHairTick=-1;playerState='';playerSince=ticks;deathDelay=0;transitionDelay=12;
 try{renderLayers();}catch(e){layerBack=layerFront=null;log('Camadas gráficas: '+e.message);}
 log(`${map.name} / ${room.name}: ${room.cols} × ${room.rows} tiles; ${items.length} entidades.`);
}
function renderLayers(){layerBack=null;layerFront=null;const w=room.cols*8,h=room.rows*8;if(w*h>8000000)return;const make=()=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};layerBack=make();layerFront=make();drawTiles(layerBack.getContext('2d'),false,0,0,room.cols,room.rows);drawTiles(layerFront.getContext('2d'),true,0,0,room.cols,room.rows);}
function drawTiles(c,fg,x0,y0,x1,y1){const grid=fg?room.fg:room.bg;if(!grid)return;c.imageSmoothingEnabled=false;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(occupied(grid[y][x])){if(art&&art.tile(c,grid,x,y,fg?art.fg:art.bg))continue;c.fillStyle=fg?'#435774':'#25334b';c.fillRect(x*8,y*8,8,8);if(fg){c.fillStyle='#526b87';if(!occupied(grid[y-1]?.[x]))c.fillRect(x*8,y*8,8,1);if(!occupied(grid[y]?.[x-1]))c.fillRect(x*8,y*8,1,8);}}}
function loadFiles(files){if(mode==='campaign'||mode==='loading')return;const at=++artToken;art=null;dialogData=new Map();loadDialog(files).then(d=>{if(at===artToken){dialogData=d;log('Diálogos locais: '+d.size+' chaves.');}}).catch(e=>log('Diálogos: '+e.message));generation++;mapFiles=files.filter(f=>/(^|\/)Content\/Maps\/.*\.bin$/i.test(f.webkitRelativePath)).sort((a,b)=>a.name.localeCompare(b.name));$('files').textContent=`${files.length} arquivos · FNA.dll: ${files.some(f=>/^FNA\.dll$/i.test(f.name))?'encontrada':'não armazenada (dispensável)'} · ${mapFiles.length} mapas`;$('maps').replaceChildren(new Option('Escolha um mapa',''),...mapFiles.map((f,i)=>new Option(f.name,i)));$('maps').disabled=!mapFiles.length;if(!mapFiles.length)log('Selecione a pasta que contém Content/Maps.');if(mode==='lab'&&mapFiles.length){$('maps').value='0';$('maps').dispatchEvent(new Event('change'));}menu.filesReady(mapFiles);$('artStatus').textContent='Lendo atlas locais…';try{renderLayers();}catch(e){layerBack=layerFront=null;log(e.message);}loadArt(files,s=>{if(at===artToken)log(s);}).then(a=>{if(at!==artToken)return;art=a;$('artStatus').textContent='Atlas original carregado · '+a.portraitCount+' retratos disponíveis · renderização aproximada';renderLayers();}).catch(e=>{if(at!==artToken)return;$('artStatus').textContent='Gráficos alternativos · '+e.message;log('Atlas: '+e.message);});}
let importGeneration=0,assetBusy=false;
const cacheNote=s=>{$('assetCacheStatus').textContent=s;};
function setAssetBusy(value){assetBusy=value;for(const id of ['folder','cacheFolder','forgetAssets','localZip','zipFile'])$(id).disabled=value;}
$('folder').addEventListener('change',async()=>{if(!$('folder').files.length||assetBusy||mode==='campaign'||mode==='loading')return;const files=[...$('folder').files];try{validateAssets(gameAssets(files));}catch(e){cacheNote(e.message);log(e.message);return;}++importGeneration;setAssetBusy(true);cacheNote('Guardando arquivos para uso offline…');try{navigator.storage?.persist?.().catch(()=>{});const n=await storeAssets(files);cacheNote(n+' arquivos guardados neste navegador.');}catch(e){cacheNote('Não foi possível guardar a nova pasta; disponível apenas nesta sessão: '+e.message);}finally{setAssetBusy(false);loadFiles(files);$('folder').value='';}});
$('maps').addEventListener('change',async()=>{const n=$('maps').value;if(n===''||mode!=='lab')return;const token=++generation;try{const f=mapFiles[Number(n)];if(f.size>32*1024*1024)throw Error('Mapa maior que 32 MiB');const m=decodeMap(await f.arrayBuffer());if(token!==generation||mode!=='lab')return;const old=map;map=m;try{const start=firstAccessibleRoom(m.rooms);if(start<0)throw Error('Nenhuma sala tem posição segura no motor atual.');chooseMap(f.webkitRelativePath,start);$('roomAudit').textContent=m.rooms.length+' salas encontradas neste mapa. Selecione qualquer sala no menu acima.';}catch(e){map=old;throw e;}}catch(e){if(token===generation)log('Falha ao ler mapa: '+e.message);}});$('rooms').addEventListener('change',()=>{try{pendingDrop=null;releaseAfterDeath=false;loadRoom(Number($('rooms').value));}catch(e){$('rooms').value=String(ri);$('roomAudit').textContent='Não foi possível abrir a sala: '+e.message;log(e.message);}});action('demo',demo);
const codes=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS','Space','KeyC','KeyX','KeyZ','ShiftLeft','ShiftRight','KeyR','KeyE','Enter']);canvas.addEventListener('keydown',e=>{if(codes.has(e.code)){e.preventDefault();keys.add(e.code);if(e.code==='KeyR'&&!e.repeat&&!dialog&&!paused)respawn(false);}});addEventListener('keyup',e=>keys.delete(e.code));canvas.addEventListener('blur',()=>{keys.clear();if(mode!=='menu'&&!paused&&!window.celesteFullscreenChanging)setPaused(true);});addEventListener('blur',()=>{keys.clear();if(mode!=='menu'&&!paused)setPaused(true);});
$('deadzone').addEventListener('input',()=>{$('deadzoneValue').textContent=$('deadzone').value+'%';});
let activePad=null,padInput=neutral(),pauseHeld=false,paused=false;
let pauseSelection=0,pausePrevious={};
function pauseFocus(i=0){const buttons=[...$('pauseMenu').querySelectorAll('button')];pauseSelection=(i+buttons.length)%buttons.length;buttons.forEach((b,j)=>b.classList.toggle('selected',j===pauseSelection));if(document.fullscreenElement===$('app')&&mode!=='menu')canvas.focus({preventScroll:true});else buttons[pauseSelection]?.focus({preventScroll:true});}
function setPaused(value){if(mode==='loading')return;paused=value;keys.clear();if(!value)dialogRelease=true;$('pauseMenu').hidden=!paused||mode==='menu';if(paused&&mode!=='menu')pauseFocus();else if(!paused&&mode!=='menu')canvas.focus({preventScroll:true});$('pause').textContent=paused?'Continuar':'Pausar';$('pauseStatus').textContent=paused?'Pausado':'';}
action('pause',()=>setPaused(!paused));
function pollPad(){
  let pads=[];try{pads=navigator.getGamepads?.()||[];}catch{}
  const p=selectPad(pads,activePad?.index),changed=p?.index!==activePad?.index||p?.id!==activePad?.id;
  activePad=p;
  const status=!p?'Controle: aguardando conexão. Pressione X no DualSense.':p.mapping!=='standard'?'Controle detectado, mas sem mapeamento padrão. Reconecte por USB ou teste outro navegador.':`${isDualSense(p)?'DualSense':'Controle padrão'} conectado · ${p.id||'Gamepad'} · mapeamento padrão`;
  if($('padStatus').textContent!==status)$('padStatus').textContent=status;
  const state=readPad(p,Number($('deadzone').value)/100);
  const focused=document.hasFocus()&&!document.hidden;
  padInput=focused?state.input:neutral();
  menu.poll(padInput);const edges=menuEdges(padInput,pausePrevious);pausePrevious=edges.now;
  if(focused&&!changed&&state.pause&&!pauseHeld&&mode!=='menu'&&mode!=='loading')setPaused(!paused);
  else if(focused&&mode!=='menu'&&mode!=='loading'&&paused){if(edges.pressed.up||edges.pressed.left)pauseFocus(pauseSelection-1);if(edges.pressed.down||edges.pressed.right)pauseFocus(pauseSelection+1);if(edges.pressed.ok)$('pauseMenu').querySelectorAll('button')[pauseSelection]?.click();if(edges.pressed.back)setPaused(false);}
  pauseHeld=state.pause;
  const [x,y,j,d,g]=padInput;
  const live=p?.mapping==='standard'?`Direção: ${x}, ${y} · Pulo: ${j?'sim':'não'} · Dash: ${d?'sim':'não'} · Agarrar: ${g?'sim':'não'}`:'';
  if($('padLive').textContent!==live)$('padLive').textContent=live;
}
function input(){const k=(...a)=>a.some(c=>keys.has(c));return mergeInput([+(k('ArrowRight','KeyD'))-+(k('ArrowLeft','KeyA')),+(k('ArrowDown','KeyS'))-+(k('ArrowUp','KeyW')),+(k('Space','KeyC')),+(k('KeyX','ShiftLeft','ShiftRight')),+(k('KeyZ'))],padInput);}

function respawn(count=true){
 // An unconfirmed drop never changes the last checkpoint or its collectibles.
 if(pendingDrop){const old=pendingDrop;pendingDrop=null;loadRoom(old.index);spawn=[...old.spawn];collected=new Set(old.collected);berries=old.berries;}
 if(count){deaths++;beep(150,.15,'triangle');}
 core.reset(...spawn);trail=[];playerHair.length=0;lastHairTick=-1;playerState='';playerSince=ticks;deathDelay=count?12:0;transitionDelay=12;releaseAfterDeath=true;
 for(const e of items)e.cooldown=0;
 saveCampaign();
}
const rectHit=(x,y,w,h,a,b,c,d)=>x<a+c&&x+w>a&&y<b+d&&y+h>b;
function hazard(e){const n=e.name.toLowerCase(),w=Number(e.width)||8,h=Number(e.height)||8;if(n.includes('spikesup'))return [e.x,e.y-3,w,3];if(n.includes('spikesdown'))return [e.x,e.y,w,3];if(n.includes('spikesleft'))return [e.x-3,e.y,3,h];if(n.includes('spikesright'))return [e.x,e.y,3,h];if(n==='spinner')return [e.x-5,e.y-5,10,10];return null;}
function enterRoom(i,tx,ty,drop=false){
 const origin=ri,r=map.rooms[i],vx=core.player_vx()||(r.x===room.x+room.width?90:r.x+r.width===room.x?-90:0),vy=core.player_vy()||(r.y+r.height===room.y?-100:0),a=clamp(tx-r.x-3,0,r.width-6),b=clamp(ty-r.y-5,0,r.height-10);
 if(drop&&!pendingDrop)pendingDrop={index:ri,room:room.name,spawn:[...spawn],collected:[...collected],berries,stable:0};
 try{loadRoom(i,[a,b],true);if(!drop){core.impulse(vx,vy);if(!pendingDrop)saveCampaign();}else core.impulse(vx,Math.max(1,vy));updateTutorial();}
 catch(e){log('Transição: '+e.message);if(!pendingDrop&&ri!==origin)loadRoom(origin);respawn();}
}
function roomTransition(ax,ay){
 if(deathDelay||releaseAfterDeath)return;
 const x=core.player_x(),y=core.player_y(),vy=core.player_vy();
 if(y>=room.height){
  const exit=vy>0?findEdgeExit(map.rooms,ri,x,y,0,1):null;
  if(!exit){respawn();return;}
  enterRoom(exit.index,exit.tx,exit.ty,true);return;
 }
 if(y+10>room.height||transitionDelay)return;
 let dx=0,dy=0;
 if(ax<0&&x<1.1)dx=-1;
 else if(ax>0&&x+6>room.width-1.1)dx=1;
 else if((ay<0||vy<-10)&&y<1.1)dy=-1;
 if(!dx&&!dy)return;
 const target=findEdgeExit(map.rooms,ri,x,y,dx,dy);
 if(!target){if(!pendingDrop&&mode==='campaign'&&prologueExit(room,chapterIndex,dx,dy))finish(false);return;}
 enterRoom(target.index,target.tx,target.ty);
}
function confirmDrop(){
 if(!pendingDrop)return;
 const x=core.player_x(),y=core.player_y();
 const safe=core.on_ground()&&safePosition(room,x,y)&&core.free_at(x,y);
 pendingDrop.stable=safe?pendingDrop.stable+1:0;
 if(pendingDrop.stable>=3){pendingDrop=null;saveCampaign();}
}

let previousDash=0,previousJump=0;
function update(){ticks++;if(transitionDelay)transitionDelay--;if(deathDelay){deathDelay--;return;}const v=input();if(releaseAfterDeath){if(v.some(Boolean))return;releaseAfterDeath=false;return;}core.tick(...v);if(v[2]&&!previousJump&&core.player_vy()<0)beep(440);if(core.dashing()&&!previousDash)beep(620,.13,'triangle');previousDash=core.dashing();previousJump=v[2];const x=core.player_x(),y=core.player_y();if(core.dashing()&&!reducedMotion&&ticks%2===0)trail.push({x,y,t:10,face:core.facing(),frame:playerPose().frame});trail=trail.filter(p=>--p.t>0);for(const e of items){if(e.cooldown)e.cooldown--;const h=hazard(e);if(h&&rectHit(x,y,6,10,...h)){respawn();return;}const n=e.name.toLowerCase();if((n==='refill'||n==='refilltwo')&&!e.cooldown&&rectHit(x,y,6,10,e.x-6,e.y-6,12,12)&&(core.dash_left()===0||core.energy()<100)){core.refill();e.cooldown=150;beep(850,.12);}if(isBerry(e)&&!collected.has(e.id)){const p=berryPosition(e,ticks,reducedMotion);if(rectHit(x,y,6,10,p.x-5,p.y-5,10,10)){collected.add(e.id);berries++;beep(1000,.15);}}if(n==='spring'&&!e.cooldown&&core.player_vy()>=0&&rectHit(x,y,6,10,e.x-8,e.y-6,16,8)){core.impulse(core.player_vx(),-235);core.refill();e.cooldown=18;beep(550);}}
 if(y+10>room.height){roomTransition(v[0],v[1]);return;}confirmDrop();
 if(!pendingDrop&&!transitionDelay&&mode==='campaign'&&(room.triggers||[]).some(t=>completionTrigger(t)&&rectHit(x,y,6,10,Number(t.x)||0,Number(t.y)||0,Number(t.width)||8,Number(t.height)||8))){finish(false);return;}roomTransition(v[0],v[1]);}
function entityDraw(e){const bridges=bridgeSegments(e,room);if(bridges.length){for(const b of bridges){ctx.fillStyle='#483c3a';ctx.fillRect(b.x,b.y-2,b.width,5);ctx.fillStyle='#a38b78';ctx.fillRect(b.x,b.y-2,b.width,2);ctx.fillStyle='#6d5b55';for(let x=b.x;x<b.x+b.width;x+=8)ctx.fillRect(x,b.y+3,Math.min(2,b.x+b.width-x),8);ctx.fillStyle='#a8b9cc';for(let x=b.x;x<b.x+b.width;x+=24)ctx.fillRect(x,b.y-10,1,8);ctx.fillRect(b.x,b.y-10,b.width,1);}return;}const npc=npcInfo(e,chapterIndex);if(npc){const prefix=npc.sprite.replace(/\d+$/,'');const phase=Math.floor(visualClock/16.67)+Math.floor(e.x+e.y);const face=core.player_x()+3<e.x;const active=dialog?.pages[dialog.index]?.person===npc.kind;const candidates=active?[prefix.replace(/(?:idle|sleep|theo|oshiro)$/,'talk'),prefix]:[prefix];const animated=['granny','bird','badeline','evil'].includes(npc.kind)||active;if(!(animated&&art?.animated(ctx,candidates,e.x,e.y,phase,12,face,'feet'))&&!art?.sprite(ctx,npc.sprite,e.x,e.y,face)){ctx.fillStyle='#c6b7cf';ctx.fillRect(e.x-4,e.y-14,8,14);ctx.fillStyle='#ffe0c5';ctx.fillRect(e.x-3,e.y-17,6,6);}return;}const n=e.name.toLowerCase();if(n==='refill'||n==='refilltwo'){if(e.cooldown)return; const phase=ticks+Math.floor(e.x*2+e.y);const bob=reducedMotion?0:Math.round(Math.sin(phase/12)*2);if(art?.animated(ctx,n==='refilltwo'?['objects/refillTwo/idle','objects/refilltwo/idle','objects/refill/idle']:['objects/refill/idle'],e.x,e.y+bob,phase,6,false,'center'))return;ctx.fillStyle='#83f1ab';ctx.beginPath();ctx.moveTo(e.x,e.y-6);ctx.lineTo(e.x+5,e.y);ctx.lineTo(e.x,e.y+6);ctx.lineTo(e.x-5,e.y);ctx.fill();return;}if(isBerry(e)){if(!collected.has(e.id))drawBerry(ctx,art,e,ticks,reducedMotion);return;}const h=hazard(e);if(h){ctx.fillStyle='#e2e8ee';if(n==='spinner'){ctx.fillRect(...h);return;}const [x,y,w,z]=h;ctx.beginPath();if(w>=z){for(let i=0;i<w;i+=4){ctx.moveTo(x+i,n.includes('up')?y+z:y);ctx.lineTo(x+i+2,n.includes('up')?y:y+z);ctx.lineTo(x+i+4,n.includes('up')?y+z:y);}}else{for(let i=0;i<z;i+=4){ctx.moveTo(n.includes('left')?x+w:x,y+i);ctx.lineTo(n.includes('left')?x:x+w,y+i+2);ctx.lineTo(n.includes('left')?x+w:x,y+i+4);}}ctx.fill();return;}if(n==='jumpthru'){ctx.fillStyle='#987f66';ctx.fillRect(e.x,e.y,Number(e.width)||8,4);ctx.fillStyle='#c6a689';ctx.fillRect(e.x,e.y,Number(e.width)||8,1);return;}if(n==='spring'){if(art?.animated(ctx,e.cooldown?['objects/spring/white','objects/spring/spring']:['objects/spring/white'],e.x,e.y,e.cooldown?18-e.cooldown:0,3,false,'feet',false))return;ctx.fillStyle='#b8d6de';ctx.fillRect(e.x-8,e.y-4,16,4);ctx.fillStyle='#ee7768';ctx.fillRect(e.x-8,e.y-6,16,2);}else if($('markers').checked&&n!=='player'){ctx.fillStyle='#e9bd68';ctx.fillRect(e.x-1,e.y-1,3,3);}}
function playerPose(){
 const vx=core.player_vx(),vy=core.player_vy();
 const state=core.dashing()?'dash':core.climbing()?(Math.abs(vy)>8?'climb':'climbIdle'):!core.on_ground()?(vy<-10?'jump':'fall'):Math.abs(vx)>10?'run':'idle';
 if(state!==playerState){playerState=state;playerSince=ticks;}
 const options={run:['runFast','run','walk'],idle:['idle'],jump:['jumpFast','jump','fall'],fall:['fallFast','fall','jump'],dash:['dash','dashFast','jump'],climb:['climbUp','climb','wallslide'],climbIdle:['climbIdle','climb','wallslide']};
 const step=state==='run'?Math.max(3,Math.round(7-Math.min(4,Math.abs(vx)/45))):state==='idle'?10:state==='dash'?2:5;
 const loop=['run','idle','climb','climbIdle'].includes(state);
 const frame=art?.sequence(options[state].map(n=>'characters/player/'+n),ticks-playerSince,step,loop)||'characters/player/idle00';
 return {frame,state};
}
function player(){
 const x=Math.round(core.player_x()),y=Math.round(core.player_y()),face=core.facing(),pose=playerPose();
 if(deathDelay)return;
 const root=hairRoot(x+3,y+10,face,pose.state,(art?.spriteMetrics(pose.frame)||art?.spriteMetrics('characters/player/idle00'))),color=hairColor(core.dash_left(),core.dashing());
 if(lastHairTick!==ticks||!playerHair.length){updateHair(playerHair,root,face,core.player_vx(),core.player_vy(),ticks,!playerHair.length,reducedMotion);lastHairTick=ticks;}
 drawHair(ctx,art,playerHair,color);
 if(art?.sprite(ctx,pose.frame,x+3,y+10,face<0)||art?.sprite(ctx,'characters/player/idle00',x+3,y+10,face<0)){drawCrown(ctx,root,color);return;}
 ctx.fillStyle=color;ctx.fillRect(x-2,y,8,4);ctx.fillStyle='#ffd7b1';ctx.fillRect(x+1,y+2,5,4);ctx.fillStyle='#93c9ea';ctx.fillRect(x,y+6,6,3);ctx.fillStyle='#3c465c';ctx.fillRect(x,y+9,6,2);
}
function draw(){const px=core.player_x(),py=core.player_y(),maxX=Math.max(0,room.cols*8-320),maxY=Math.max(0,room.rows*8-180);cam[0]+=(clamp(px-157,0,maxX)-cam[0])*.12;cam[1]+=(clamp(py-85,0,maxY)-cam[1])*.12;const cx=Math.round(cam[0]),cy=Math.round(cam[1]);const g=ctx.createLinearGradient(0,0,0,180);g.addColorStop(0,'#19243d');g.addColorStop(1,'#30415c');ctx.fillStyle=g;ctx.fillRect(0,0,320,180);ctx.save();ctx.translate(-cx,-cy);const range=[Math.max(0,Math.floor(cx/8)),Math.max(0,Math.floor(cy/8)),Math.min(room.cols,Math.ceil((cx+320)/8)),Math.min(room.rows,Math.ceil((cy+180)/8))];if(layerBack)ctx.drawImage(layerBack,0,0);else drawTiles(ctx,false,...range);const decals=layer=>{for(const d of room.decals||[])if(d.layer===layer&&typeof d.texture==='string'&&Number.isFinite(d.x)&&Number.isFinite(d.y)){let path=d.texture.replace(/\\/g,'/').replace(/\.png$/i,'');if(!path.startsWith('decals/'))path='decals/'+path;const prefix=path.replace(/\d+$/,'');if(reducedMotion||!art?.animated(ctx,[prefix],d.x,d.y,ticks+Math.floor(d.x+d.y),9,Number(d.scaleX)<0,'center'))art?.sprite(ctx,path,d.x,d.y,Number(d.scaleX)<0,'center');}};decals('bgdecals');if(layerFront)ctx.drawImage(layerFront,0,0);else drawTiles(ctx,true,...range);for(const e of items)entityDraw(e);for(const p of trail){ctx.save();ctx.globalAlpha=p.t/22;if(!p.frame||!art?.sprite(ctx,p.frame,p.x+3,p.y+10,p.face<0)){ctx.fillStyle='#88d8ff';ctx.fillRect(p.x,p.y,6,10);}ctx.restore();}player();decals('fgdecals');ctx.restore();ctx.fillStyle='#111b2bd9';ctx.fillRect(4,4,92,17);ctx.font='7px monospace';ctx.fillStyle='#f1f4fc';ctx.fillText(`DASH ${core.dash_left()}   BERRY ${berries}`,8,11);ctx.fillStyle='#52617a';ctx.fillRect(8,15,82,3);ctx.fillStyle=core.energy()>20?'#8de0bd':'#ef7c7c';ctx.fillRect(8,15,82*core.energy()/110,3);const status=`Sala ${room.name} · ${berries} morangos · ${deaths} reinícios · ${core.dash_left()} dash`;if($('stats').textContent!==status)$('stats').textContent=status;} 
function drawFullscreenPause(){
 ctx.save();ctx.fillStyle='#101827c9';ctx.fillRect(0,0,320,180);ctx.fillStyle='#19243af5';roundBox(ctx,91,38,138,102,7);ctx.fill();ctx.strokeStyle='#8ea4c7';ctx.stroke();ctx.textAlign='center';ctx.fillStyle='#fff2f6';ctx.font='bold 13px sans-serif';ctx.fillText('Pausado',160,55);
 const labels=['Continuar','Reiniciar sala','Menu principal'];for(let i=0;i<labels.length;i++){const y=64+i*19;ctx.fillStyle=i===pauseSelection?'#52698e':'#27364f';roundBox(ctx,102,y,116,16,3);ctx.fill();ctx.fillStyle='#fff';ctx.font='9px sans-serif';ctx.fillText(labels[i],160,y+11);}
 ctx.fillStyle='#b4c5e5';ctx.font='7px sans-serif';ctx.fillText('Setas / direcional · Enter / ✕',160,132);ctx.restore();
}
let last=0,acc=0;function frame(t){if(visualLast&&!document.hidden&&mode!=='menu'&&!paused)visualClock+=Math.min(t-visualLast,100);visualLast=t;if(last)acc+=Math.min(t-last,100);last=t;pollPad();const hadDialog=!!dialog;dialogueTick();if(dialogRelease&&!padInput.some(Boolean)&&!keys.size&&!activePad?.buttons?.[3]?.pressed)dialogRelease=false;if(dialog||hadDialog||dialogRelease||mode==='menu'||mode==='loading'||paused||document.hidden||!document.hasFocus()){acc=0;}else while(acc>=1000/60&&mode!=='menu'&&mode!=='loading'&&!paused&&!dialog){update();acc-=1000/60;}if(mode!=='menu'){draw();drawDialogue();if(paused&&document.fullscreenElement===$('app'))drawFullscreenPause();}requestAnimationFrame(frame);}
const key=()=>JSON.stringify([currentId,room.name]);function db(){return new Promise((ok,fail)=>{const r=indexedDB.open('celeste-port-local',1);r.onupgradeneeded=()=>r.result.createObjectStore('positions');r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);});}
async function storage(write){const k=key(),value=write?{pos:[core.player_x(),core.player_y()],collected:[...collected],berries,deaths}:null,d=await db();try{return await new Promise((ok,fail)=>{const tx=d.transaction('positions',write?'readwrite':'readonly'),s=tx.objectStore('positions'),r=write?s.put(value,k):s.get(k);tx.oncomplete=()=>ok(r.result);tx.onerror=()=>fail(tx.error);tx.onabort=()=>fail(tx.error);});}finally{d.close();}}
action('save',async()=>{if(mode==='campaign'){saveCampaign();log('Progresso da campanha salvo.');return;}await storage(true);log('Progresso desta sala salvo localmente.');});action('restore',async()=>{if(mode==='campaign'){const record=menu.slot?.records[chapterIndex];if(record)restoreRecord(record);return;}const oldKey=key(),d=await storage(false),pos=Array.isArray(d)?d:d?.pos;if(mode!=='lab'||key()!==oldKey)return;if(!pos||!safePosition(room,...pos)||!core.free_at(...pos))throw Error('Nenhum save válido nesta sala');core.reset(...pos);if(!Array.isArray(d)){collected=new Set(d.collected||[]);berries=d.berries||0;deaths=d.deaths||0;}log('Progresso restaurado.');canvas.focus();});async function toggleSound(){audio??=new AudioContext();await audio.resume();soundOn=!soundOn;$('audio').textContent=soundOn?'Som: ligado':'Som: desligado';if(soundOn)beep(660);return soundOn;}action('audio',async()=>{await toggleSound();canvas.focus();});action('reset',()=>{respawn(false);canvas.focus();});
let mode='menu',chapterIndex=-1,settingsOpen=false;
function visibility(id,visible){$(id).hidden=!visible;}
function panels(){const isMenu=mode==='menu',lab=mode==='lab';$('playPanel').inert=mode==='loading';visibility('front',isMenu);visibility('portablePanel',isMenu);visibility('gameHeader',lab);visibility('playPanel',!isMenu);visibility('labSelectors',lab);visibility('assetPanel',lab);visibility('controllerPanel',lab||(!isMenu&&settingsOpen));visibility('diagnostics',lab||(!isMenu&&settingsOpen));visibility('disclaimer',lab);visibility('assistNext',mode==='campaign');visibility('assistRoom',mode==='campaign');visibility('roomAccess',mode==='campaign');if(mode!=='campaign')$('roomPicker').hidden=true;visibility('assetBack',isMenu);visibility('tutorial',mode==='campaign'&&chapterIndex===0);$('chapterLabel').textContent=lab?'Laboratório de mapas':chapters[chapterIndex]?.title||'';}
function showMenu(){$('roomPicker').hidden=true;generation++;closeDialog();if(mode==='campaign')saveCampaign();mode='menu';setPaused(true);settingsOpen=false;panels();}
function snapshot(){if(pendingDrop)return {room:pendingDrop.room,pos:[...pendingDrop.spawn],collected:[...pendingDrop.collected],berries:pendingDrop.berries,deaths};const pos=[core.player_x(),core.player_y()];return {room:room.name,pos:checkpointPosition(room,spawn,pos,core.on_ground()&&!deathDelay&&!releaseAfterDeath),collected:[...collected],berries,deaths};}
function saveCampaign(){if(mode==='campaign'&&chapterIndex>=0&&room)menu.save(chapterIndex,{...snapshot(),roomAssisted});}
function restoreRecord(record){roomAssisted=record.roomAssisted===true;pendingDrop=null;releaseAfterDeath=false;closeDialog();let i=map.rooms.findIndex(r=>r.name===record.room);if(i>=0){try{loadRoom(i);}catch(e){log('Checkpoint indisponível: '+e.message);i=-1;}}if(i>=0&&record.pos?.length===2&&safePosition(room,...record.pos)&&core.free_at(...record.pos))core.reset(...record.pos);else if(i<0)log('Checkpoint antigo não encontrado; usando a primeira sala.');collected=new Set(Array.isArray(record.collected)?record.collected:[]);berries=Number(record.berries)||0;deaths=Number(record.deaths)||0;dialogRelease=true;}
function updateTutorial(){if(mode!=='campaign'||chapterIndex!==0)return;const n=room.name.replace(/^lvl_/i,'');const text={'-1':'Prólogo · Use o analógico ou as setas para caminhar.','0':'Pule com ✕ / C / Espaço.','1':'Segure R1 / L1 ou Z para agarrar. Suba usando a direção.','2':'Combine salto e escalada para atravessar.','3':'Use □ / ○ ou X e uma direção para dar dash.'};$('tutorial').textContent=text[n]||'Explore o caminho e avance pela saída da sala.';}
async function playChapter(i,record){const f=mapFiles.find(f=>f.name.toLowerCase()===chapters[i].file.toLowerCase());if(!f)throw Error('Mapa não encontrado');if(f.size>32*1024*1024)throw Error('Mapa maior que 32 MiB');const token=++generation,m=decodeMap(await f.arrayBuffer());if(token!==generation)throw Error('Seleção alterada');const start=initialRoom(m.rooms,i);if(!m.rooms[start]||!findSpawn(m.rooms[start]))throw Error('Mapa sem ponto inicial seguro');map=m;chooseMap(f.webkitRelativePath,start);if(record)restoreRecord(record);chapterIndex=i;mode='campaign';dialogRelease=true;settingsOpen=false;panels();updateTutorial();setPaused(false);canvas.focus();}
function finish(assisted){if(mode!=='campaign'||menu.busy||(!assisted&&(deathDelay||releaseAfterDeath||pendingDrop)))return;const n=chapterIndex;const help=assisted||roomAssisted;mode='loading';keys.clear();paused=true;closeDialog();$('playPanel').inert=true;$('pauseMenu').hidden=true;$('pauseStatus').textContent='Carregando próximo capítulo…';menu.complete(n,help).catch(e=>{log(e.message);menu.show('slot');});}
function assistRoom(){if(mode!=='campaign'||menu.busy)return;const i=nextAssistedRoom(map.rooms,ri,chapterIndex);if(i===null){finish(true);return;}loadRoom(i);pendingDrop=null;releaseAfterDeath=false;roomAssisted=true;saveCampaign();updateTutorial();setPaused(false);canvas.focus();}
function lab(){closeDialog();mode='lab';chapterIndex=-1;panels();demo();if(mapFiles.length){$('maps').value='0';$('maps').dispatchEvent(new Event('change'));}setPaused(false);canvas.focus();}
const menu=createMenu({showMenu,play:playChapter,saveNow:saveCampaign,lab,pick:()=>$('folder').click(),zip:()=>{if(!assetBusy)$('zipFile').click();},assets:()=>{visibility('assetPanel',true);$('folder').focus();$('assetPanel').scrollIntoView({block:'nearest'});},controller:()=>{visibility('controllerPanel',true);$('deadzone').focus();$('controllerPanel').scrollIntoView({block:'nearest'});},toggleSound:async()=>{const on=await toggleSound();$('menuNotice').textContent=on?'Som ligado.':'Som desligado.';},fullscreen:()=>window.celesteFullscreen()});
action('roomAccess',()=>{if(mode!=='campaign'||pendingDrop)return;setPaused(true);const select=$('chapterRooms');select.replaceChildren(...map.rooms.map((r,i)=>new Option(r.name+' ('+(i+1)+'/'+map.rooms.length+')',i)));select.value=String(ri);$('roomPicker').hidden=false;$('roomPickerNote').textContent='Escolha qualquer sala deste capítulo. A mudança será registrada como assistida.';select.focus();});
action('closeRoomPicker',()=>{$('roomPicker').hidden=true;setPaused(false);});
action('jumpRoom',()=>{if(mode!=='campaign'||pendingDrop)return;const i=Number($('chapterRooms').value);if(!Number.isInteger(i)||!map.rooms[i])return;if(i!==ri){if(!confirm('Abrir esta sala e registrar o capítulo como assistido?'))return;try{loadRoom(i);roomAssisted=true;releaseAfterDeath=false;saveCampaign();updateTutorial();}catch(e){$('roomPickerNote').textContent=e.message;return;}}$('roomPicker').hidden=true;setPaused(false);});
let auditing=false;action('auditRooms',async()=>{if(auditing)return;auditing=true;$('auditRooms').disabled=true;const list=[...mapFiles],out=$('roomAudit'),token=artToken;let total=0,access=0,missing=0,unlinked=0,errors=0;const lines=[];try{for(let i=0;i<list.length;i++){if(token!==artToken||mode!=='lab')break;const f=list[i];out.textContent='Analisando '+(i+1)+'/'+list.length+': '+f.name;await new Promise(resolve=>setTimeout(resolve,0));try{if(f.size>32*1024*1024)throw Error('Mapa excede limite');const data=decodeMap(await f.arrayBuffer()),chapter=chapters.findIndex(c=>c.file.toLowerCase()===f.name.toLowerCase()),start=firstAccessibleRoom(data.rooms,initialRoom(data.rooms,chapter));const audit=inspectRooms(data.rooms,start);total+=audit.total;access+=audit.accessible;missing+=audit.blocked.length;unlinked+=audit.unreachable.length;lines.push(f.name+': '+audit.accessible+'/'+audit.total+' com posição segura; '+audit.reachable+' ligados pelo grafo'+(audit.unreachable.length?' | sem ligação geométrica: '+audit.unreachable.join(', '):'')+(audit.blocked.length?' | sem posição segura: '+audit.blocked.join(', '):''));}catch(e){errors++;lines.push(f.name+': erro — '+e.message);}}out.textContent='Mapas analisados: '+lines.length+'/'+list.length+' | salas: '+total+' | posição segura: '+access+' | sem posição segura: '+missing+' | sem ligação geométrica: '+unlinked+' | erros de leitura: '+errors+'\n'+(lines.join('\n')||'Importe seus arquivos primeiro.')+'\nA verificação geométrica não garante que os desafios e entidades sejam completáveis.';}finally{auditing=false;$('auditRooms').disabled=false;}});
action('talk',()=>{if(paused)return;talkRequested=true;canvas.focus();});action('home',()=>{saveCampaign();menu.show('main');});action('resumeGame',()=>setPaused(false));action('pauseReset',()=>{respawn(false);setPaused(false);});action('pauseHome',()=>{saveCampaign();menu.show('main');});$('pauseMenu').addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();pauseFocus(pauseSelection+(['ArrowUp','ArrowLeft'].includes(e.code)?-1:1));}else if(e.code==='Escape'){e.preventDefault();setPaused(false);}});action('assetBack',()=>{visibility('assetPanel',false);menu.show('main');});action('gameOptions',()=>{settingsOpen=!settingsOpen;panels();});action('assistRoom',()=>{if(confirm('Passar esta sala com ajuda? O capítulo será registrado como assistido.'))assistRoom();else if(mode==='campaign')setPaused(false);});action('assistNext',()=>{if(confirm('Avançar sem concluir este capítulo? O save registrará avanço assistido, não conclusão.'))finish(true);});
canvas.addEventListener('keydown',e=>{
 if(e.code==='KeyF'&&!e.repeat){e.preventDefault();window.celesteFullscreen();return;}
 if(e.code==='KeyP'&&!e.repeat){e.preventDefault();setPaused(!paused);return;}
 if(paused&&document.fullscreenElement===$('app')&&!e.repeat){
  if(['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(e.code)){e.preventDefault();pauseFocus(pauseSelection+(['ArrowUp','ArrowLeft'].includes(e.code)?-1:1));return;}
  if(e.code==='Enter'||e.code==='Space'||e.code==='KeyC'){e.preventDefault();$('pauseMenu').querySelectorAll('button')[pauseSelection]?.click();return;}
 }
 if(e.code==='Escape'){e.preventDefault();if(dialog)closeDialog();else setPaused(!paused);}
});
canvas.addEventListener('click',e=>{if(!paused||document.fullscreenElement!==$('app'))return;const r=canvas.getBoundingClientRect(),scale=Math.min(r.width/320,r.height/180),x=(e.clientX-r.left-(r.width-320*scale)/2)/scale,y=(e.clientY-r.top-(r.height-180*scale)/2)/scale;if(x>=102&&x<=218&&y>=64&&y<121){const i=Math.floor((y-64)/19);if((y-64)%19<=16)$('pauseMenu').querySelectorAll('button')[i]?.click();}});
document.addEventListener('fullscreenchange',()=>{if(mode==='menu')return;if(paused)pauseFocus(pauseSelection);else canvas.focus({preventScroll:true});});setInterval(()=>{saveCampaign();if(mode==='campaign')updateTutorial();},3000);addEventListener('pagehide',saveCampaign);document.addEventListener('visibilitychange',()=>{if(document.hidden){saveCampaign();if(mode!=='menu'&&!paused)setPaused(true);}});
const touches=new Map();function clearTouches(){for(const code of touches.values())keys.delete(code);touches.clear();}for(const b of document.querySelectorAll('#touchControls button')){const end=e=>{const code=touches.get(e.pointerId);touches.delete(e.pointerId);if(code&&![...touches.values()].includes(code))keys.delete(code);};b.addEventListener('pointerdown',e=>{e.preventDefault();if(mode==='menu'||mode==='loading'||paused)return;canvas.focus({preventScroll:true});b.setPointerCapture(e.pointerId);touches.set(e.pointerId,b.dataset.key);keys.add(b.dataset.key);});for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,end);b.addEventListener('contextmenu',e=>e.preventDefault());}addEventListener('blur',clearTouches);document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTouches();});
action('cacheFolder',()=>$('folder').click());action('forgetAssets',async()=>{if(assetBusy||mode!=='menu'||!confirm('Remover mapas e gráficos armazenados? Seus saves serão preservados.'))return;++importGeneration;setAssetBusy(true);try{await clearAssets();location.reload();}catch(e){cacheNote(e.message);setAssetBusy(false);}});
action('exportSave',()=>{const blob=new Blob([exportSaves(localStorage)],{type:'application/json'});const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download='celeste-port-saves.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});action('importSave',()=>$('saveFile').click());$('saveFile').addEventListener('change',async()=>{const f=$('saveFile').files[0];if(!f)return;try{if(f.size>4*1024*1024)throw Error('Arquivo de save muito grande.');const text=await f.text();if(mode!=='menu'||!confirm('Substituir os três saves deste navegador? Exporte um backup antes.'))return;importSaves(localStorage,text);location.reload();}catch(e){cacheNote('Importação: '+e.message);}finally{$('saveFile').value='';}});
async function importZip(source,label){if(assetBusy||mode!=='menu')throw Error('Volte ao menu e termine a importação atual.');setAssetBusy(true);++importGeneration;cacheNote('Importando ZIP de '+label+'…');try{const blob=await source();const files=await unpackZip(blob,(n,t)=>{if(n===t||n%20===0)cacheNote('Extraindo '+n+' / '+t+' recursos…');});if(mode!=='menu')throw Error('Volte ao menu para aplicar a importação.');try{navigator.storage?.persist?.().catch(()=>{});await storeAssets(files);cacheNote(files.length+' recursos guardados neste navegador.');}catch(e){cacheNote('Recursos disponíveis nesta sessão; armazenamento falhou: '+e.message);}loadFiles(files);}catch(e){cacheNote('Importação: '+e.message);throw e;}finally{setAssetBusy(false);}}
action('localZip',()=>$('zipFile').click());$('zipFile').addEventListener('change',async()=>{const f=$('zipFile').files[0];try{if(f)await importZip(()=>Promise.resolve(f),'arquivo local');}catch(e){log(e.message);}finally{$('zipFile').value='';}});

initPWA();const bootImport=importGeneration;restoreAssets().then(files=>{if(bootImport!==importGeneration)return;if(files.length){cacheNote(files.length+' arquivos restaurados do armazenamento local.');loadFiles(files);}else cacheNote('Importe sua pasta do Celeste uma vez para jogar offline.');}).catch(e=>cacheNote('Armazenamento: '+e.message));
log('WebAssembly ativo · isolamento: '+crossOriginIsolated+' · sem servidores externos.');demo();menu.show('title');requestAnimationFrame(frame);
