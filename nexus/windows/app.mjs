import {unpackArchive} from '../miside/archive.mjs';
import {prepareWindows} from './package.mjs';
import {startGame,isMiSide,measurePresentation,usesCompactProfile,profilesFor,isSoftwareAdapter,resolveResolution,QUALITY_MODES,pagedSession,sessionDisk,clearScratch,kernelOOM} from './adapter.mjs?v=18';
import {saveGame,restoreGame,clearGame} from './local-library.mjs';

const $=id=>document.getElementById(id);
const say=s=>{const el=$('status');if(el)el.textContent=s;};
const fmtTime=sec=>{const s=Math.max(0,Math.floor(sec));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
const fmtMiB=n=>(n/1048576).toFixed(n<10485760?1:0)+' MiB';

const compactHost=usesCompactProfile(navigator.platform,navigator.userAgent);
let memoryProfiles,releaseSession,softwareGpu=false,activeSize=null;
let profile=0;
const MAX_LOG_LINES=250;
let game,handle,busy=false,runtime,crash='',runId=0,watchTimer=null,resizeObserver=null,startAt=0,lastFrames=0,logLines=[];

const enable=v=>{
 for(const id of ['folder','archive','prefetch','extended','quality']){const el=$(id);if(el)el.disabled=!v;}
 $('start').disabled=!v||!game;
 $('forget').disabled=!v||!game;
};

function checkMemory64(){
 if(typeof WebAssembly!=='object'||typeof WebAssembly.validate!=='function')return 'none';
 const mem64=new Uint8Array([0,97,115,109,1,0,0,0,5,3,1,4,1]);
 const mem64Shared=new Uint8Array([0,97,115,109,1,0,0,0,5,4,1,7,1,2]);
 if(!WebAssembly.validate(mem64))return 'no-mem64';
 if(!WebAssembly.validate(mem64Shared))return 'no-shared-mem64';
 return 'ok';
}

let logTimer=null;
function renderLog(){
 clearTimeout(logTimer);
 logTimer=null;
 $('log-count').textContent=String(logLines.length);
 if(!$('log-panel').open)return;
 const out=$('log-output');
 out.textContent=logLines.join('\n');
 out.scrollTop=out.scrollHeight;
}
$('log-panel').addEventListener('toggle',renderLog);
function appendLog(raw){
 const text=String(raw??'').replace(/\r/g,'').trimEnd();
 if(!text)return;
 for(const line of text.split('\n')){
  if(!line)continue;
  logLines.push(line.slice(0,400));
  if(logLines.length>MAX_LOG_LINES)logLines.shift();
 }
 if(logTimer===null)logTimer=setTimeout(renderLog,250);
}

function detectFatalLogHint(line){
 const s=String(line||'');
 if(/allocate_virtual_memory out of memory|anon mmap error Out of memory/i.test(s))return 'O Wine não conseguiu reservar memória para o jogo. Aguardando até 45 s pelo primeiro quadro.';
 if(/out of memory|failed to grow|cannot allocate.*memory/i.test(s))return 'Memória virtual insuficiente no navegador (memory64). Tente fechar outras abas e recarregar.';
 if(/GEX_W64_TOP|arena.*exhausted/i.test(s))return 'Espaço de endereçamento do Wine esgotado.';
 if(/WebGPU.*lost|device lost/i.test(s))return 'Dispositivo WebGPU perdido. Recarregue a página ou verifique a aceleração de hardware.';
 return '';
}

function setOverlay({visible,title,detail,progress}){
 const ov=$('stage-overlay');
 if(!ov)return;
 ov.hidden=!visible;
 if(title!==undefined)$('overlay-title').textContent=title;
 if(detail!==undefined)$('overlay-detail').textContent=detail;
 const bar=$('overlay-bar'),fill=$('overlay-fill');
 if(bar&&fill){
  if(typeof progress==='number'&&Number.isFinite(progress)){
   const pct=Math.max(0,Math.min(100,Math.round(progress*100)));
   bar.classList.remove('indeterminate');
   fill.style.width=pct+'%';
  }else{
   bar.classList.add('indeterminate');
   fill.style.width='35%';
  }
 }
}

function clearTimers(){
 if(watchTimer){clearInterval(watchTimer);watchTimer=null;}
 if(resizeObserver){resizeObserver.disconnect();resizeObserver=null;}
}

function updateElapsed(){
 const el=$('overlay-time');
 if(el&&startAt)el.textContent=fmtTime((performance.now()-startAt)/1000);
}

function describeProgress(p){
 const phase=p?.phase;
 if(phase==='download'){
  const done=p.download?.done||0,total=p.download?.total||0;
  const fDone=p.download?.filesDone||0,fTotal=p.download?.files||0;
  const ratio=total>0?done/total:null;
  const detail=total>0
   ?`${fmtMiB(done)} / ${fmtMiB(total)}`+(fTotal?` • ${fDone}/${fTotal} pacotes`:'')
   :`${fmtMiB(done)} baixados`;
  return {status:'Baixando runtime: '+detail,title:'Baixando runtime',detail,progress:ratio};
 }
 if(phase==='boot'){
  if(p.fetch?.name){
   const fDone=p.fetch.done||0,fTotal=p.fetch.total||0;
   const detail=fTotal>0?`Carregando ${p.fetch.name} (${fmtMiB(fDone)} / ${fmtMiB(fTotal)})`:`Carregando ${p.fetch.name}...`;
   return {status:'Inicializando Wine x64 • '+detail,title:'Inicializando runtime',detail,progress:fTotal>0?fDone/fTotal:null};
  }
  if(p.rest&&p.rest.total>0&&!p.rest.complete){
   const detail=`Pré-carregando runtime: ${fmtMiB(p.rest.done||0)} / ${fmtMiB(p.rest.total)}`;
   return {status:detail,title:'Inicializando runtime',detail,progress:(p.rest.done||0)/p.rest.total};
  }
  return {
   status:'Inicializando Wine x64 e carregando jogo (a primeira abertura pode levar alguns minutos)...',
   title:'Inicializando Wine x64',
   detail:'Carregando bibliotecas do sistema e arquivos do jogo. A primeira abertura pode levar alguns minutos.',
   progress:null
  };
 }
 if(phase==='ready'){
  if(p.fetch?.name){
   const detail=`Carregando ${p.fetch.name}...`;
   return {status:'Janela aberta • '+detail,title:'Aguardando primeiro quadro',detail,progress:null};
  }
  return {status:'Janela aberta. Aguardando renderização do jogo...',title:'Aguardando primeiro quadro',detail:'O motor Unity/Direct3D está compilando shaders iniciais.',progress:null};
 }
 if(phase==='failed'){
  const msg=String(p.error||'Erro desconhecido no runtime.');
  return {status:'Falha no runtime: '+msg,title:'Falha ao iniciar',detail:msg,progress:0,failed:true};
 }
 if(phase==='exited'){
  return {status:'Processo encerrado.',title:'Processo encerrado',detail:'',progress:0};
 }
 return {status:'Preparando runtime...',title:'Preparando runtime',detail:'Verificando arquivos locais...',progress:null};
}

// gex allows one System per document, even after shutdown.
async function launchFrame(options){
 const frame=document.createElement('iframe');
 frame.title=game.entry;
 frame.allow='fullscreen; autoplay';
 // Resize the displayed iframe only. Keep Unity and the compositor at one resolution.
 const {w,h}=options.size;
 activeSize={w,h};
 frame.width=w;
 frame.height=h;
 const fit=(width,height)=>{
  if(width>0&&height>0)frame.style.setProperty('--fit',String(Math.min(width/w,height/h)));
 };
 resizeObserver=new ResizeObserver(([entry])=>fit(entry.contentRect.width,entry.contentRect.height));
 resizeObserver.observe(options.container);
 fit(options.container.clientWidth,options.container.clientHeight);
 frame.src='./session.html?v=18';
 await new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(Error('Tempo esgotado ao abrir a sessão.')),45000);
  frame.onload=()=>{clearTimeout(timeout);resolve();};
  frame.onerror=()=>{clearTimeout(timeout);reject(Error('Falha ao carregar a sessão.'));};
  options.container.replaceChildren(frame);
 });
 const child=frame.contentWindow;
 if(typeof child?.startSession!=='function')throw Error('Não foi possível carregar o módulo da sessão.');
 frame.focus({preventScroll:true});
 return child.startSession(options);
}

async function boot(){
 if(!crossOriginIsolated){
  if(window.top!==window.self)throw Error('Abra esta página diretamente (fora de iframe) para ativar o isolamento de memória.');
  if(!navigator.serviceWorker)throw Error('Navegador sem suporte a isolamento (Service Worker indisponível).');
  if(sessionStorage.getItem('nexus-win-isolation'))throw Error('O isolamento de processos (COOP/COEP) não foi ativado. Recarregue a página ou tente outro navegador.');
  await navigator.serviceWorker.register('./isolate.js');
  await navigator.serviceWorker.ready;
  sessionStorage.setItem('nexus-win-isolation','1');
  location.reload();
  return;
 }
 sessionStorage.removeItem('nexus-win-isolation');

 try{
  const saved=localStorage.getItem('nexus-windows-quality');
  if(QUALITY_MODES.includes(saved))$('quality').value=saved;
 }catch{}
 $('quality').onchange=()=>{try{localStorage.setItem('nexus-windows-quality',$('quality').value);}catch{}};
 $('extended-label').hidden=!compactHost;
 const memStatus=checkMemory64();
 if(memStatus!=='ok'){
  throw Error(memStatus==='no-mem64'
   ?'Este navegador não suporta WebAssembly memory64 (necessário para jogos Windows x64). Use Chrome/Edge 133+ atualizado.'
   :'Este navegador não suporta memória compartilhada memory64 (necessário para threads x64). Use Chrome/Edge 133+ atualizado.');
 }

 if(!navigator.gpu)throw Error('WebGPU indisponível neste navegador. Use Chrome ou Edge recente com aceleração gráfica ativada.');
 const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'})||await navigator.gpu.requestAdapter();
 if(!adapter)throw Error('Nenhum adaptador WebGPU disponível. Verifique se a aceleração de hardware está ativa no navegador.');
 softwareGpu=isSoftwareAdapter(adapter);

 const check=await fetch(new URL('runtime/nexus-runtime.json',location.href),{cache:'no-cache'});
 if(!check.ok||!(await check.json()).nexusDirect)throw Error('Pacote gex ainda não montado.');
 runtime=launchFrame;
 try{
  const cached=await restoreGame();
  if(cached)game=await prepareWindows(cached);
 }catch(e){
  console.warn('Biblioteca local indisponível:',e.message);
 }
 enable(true);
 say(game?game.entry+' • instalação local recuperada. Clique em Jogar.':'Selecione a pasta, ZIP ou RAR do jogo.');
}

async function load(files,archive){
 if(busy)return;busy=true;game=null;enable(false);
 try{
  const list=archive?await unpackArchive(files[0],{mode:'windows',status:say,progress:(n,t)=>say('Extraindo '+n+' / '+t)}):files;
  game=await prepareWindows(list);
  let saved=false;
  try{await saveGame(game);saved=true;}catch(e){console.warn('Não foi possível guardar localmente:',e.message);}
  say(game.entry+' • '+game.count+' arquivos • '+Math.round(game.size/1048576)+' MiB. '+(saved?'Guardado neste navegador.':'Pronto nesta sessão.'));
 }catch(e){
  say(e.message);
 }finally{
  busy=false;enable(true);
 }
}

for(const id of ['folder','archive']){
 $(id).onchange=e=>{const files=[...e.target.files];e.target.value='';if(files.length)load(files,id==='archive');};
}

let closing=null;
function finish(s){
 if(closing)return closing;
 closing=shutdownSession(s).finally(()=>{closing=null;});
 return closing;
}
async function shutdownSession(s){
 ++runId;
 clearTimers();
 $('stop').disabled=true;
 say('Encerrando sessão...');
 let timeout;
 try{
  if(handle?.system?.shutdown){
   await Promise.race([handle.system.shutdown(),new Promise(resolve=>{timeout=setTimeout(resolve,3500);})]);
  }else handle?.kill();
 }catch(e){console.warn('Encerramento do runtime',e.message);}
 finally{
  clearTimeout(timeout);
  releaseSession?.();releaseSession=null;
  handle=null;activeSize=null;
  $('canvas').replaceChildren();
  setOverlay({visible:false});
  $('stage').hidden=true;
  busy=false;
  enable(true);
  say(s);
 }
}

function startWatch(id){
 clearTimers();
 let sampling=false,sample=null,changedAt=performance.now();
 watchTimer=setInterval(async()=>{
  if(id!==runId)return;
  updateElapsed();
  if(!handle||crash)return;
  if(document.hidden){sample=null;changedAt=performance.now();return;}
  const stale=Math.floor((performance.now()-changedAt)/1000);
  if(lastFrames&&stale>=8)say('Sem novos quadros há '+stale+' s. Aguardando o jogo…');
  if(sampling)return;
  sampling=true;
  try{
   const d=await handle.describe({pixels:false});
   if(id!==runId||crash)return;
   const frames=Number(d?.frames||0);
   const list=Array.isArray(d?.list)?d.list:[];
   if(frames>0&&list.length>0){
    if(!lastFrames)setOverlay({visible:false});
    const now=performance.now();
    const previous=sample;
    sample=measurePresentation(previous,d.gl,now);
    const changed=sample?sample.count!==previous?.count:frames!==lastFrames;
    if(changed)changedAt=now;
    if(changed||stale<8){
     lastFrames=frames;
     const win=list.find(w=>String(w).includes('"')&&!String(w).endsWith('""'))||list[0];
     const match=/"([^"]+)"/.exec(String(win));
     const label=match?match[1]:game?.entry||'Jogo';
     const res=activeSize?` • ${activeSize.w}×${activeSize.h}`:'';
     say(`Em execução • ${label}${res} • ${sample?.fps==null?frames+" quadros do compositor":sample.fps+" FPS apresentados"} • ${fmtTime((performance.now()-startAt)/1000)}`);
    }
   }
  }catch{
   // ignore transient describe errors while runtime boots
  }finally{sampling=false;}
 },1000);
}

async function play(retry=false,disk=null){
 if(busy||!game)return;
 if(!retry){
  profile=0;
  memoryProfiles=profilesFor(compactHost,$('extended').checked,softwareGpu?0:(navigator.deviceMemory||0),game);
 }
 const id=++runId;
 busy=true;enable(false);crash='';lastFrames=0;if(!retry)logLines=[];startAt=performance.now();
 $('log-output').textContent='';$('log-count').textContent='0';
 const memoryGiB=memoryProfiles[profile];
 const quality=$('quality').value;
 if(isMiSide(game)&&memoryGiB<=6.5)appendLog('[NEXUS] MiSide • compatibilidade Unity • 2 CPUs virtuais • renderização direta.');
 const chosenRes=resolveResolution(game,{quality,memoryGiB,softwareGpu});
 appendLog(disk?.reason?'[NEXUS] Disco paginado fora do kernel ('+disk.reason+'), cache de 64 MiB.':disk?'[NEXUS] Disco temporário local (OPFS), cache de 16 MiB.':'[NEXUS] Disco em memória.');
 appendLog(`[NEXUS] Limite de memória do Wine: ${memoryGiB} GiB • Resolução: ${chosenRes.w}×${chosenRes.h}${softwareGpu?' (GPU software)':''}.`);
 let memoryFailed=false,guestFailure=false,lastUpdate=-Infinity,phase='';
 function stopBlockedGuest(){
  if(id!==runId||lastFrames||crash||!handle)return;
  const message='O Wine não conseguiu reservar memória para o jogo com o limite de '+memoryGiB+' GiB. A sessão foi encerrada antes do primeiro quadro.';
  appendLog('[NEXUS] '+message);
  finish(message);
  $('log-panel').open=true;
 }
 async function recover(){
  if(id!==runId||!memoryFailed||!handle)return;
  const again=profile+1<memoryProfiles.length;
  await finish(again?'Reduzindo a reserva de memória...':'O navegador recusou a reserva de '+memoryGiB+' GiB. Encerre outros aplicativos e tente novamente.');
  if(again){
   busy=true;enable(false);
   profile++;
   const token=runId;
   setTimeout(()=>{if(token===runId){busy=false;startExclusive(true);}},1200);
  }else $('log-panel').open=true;
 }
 $('stage').hidden=false;
 $('stop').disabled=true;
 setOverlay({visible:true,title:'Preparando runtime',detail:'Conectando ao pacote gex e montando arquivos locais...',progress:null});
 updateElapsed();
 $('stage').scrollIntoView({behavior:'smooth',block:'nearest'});
 startWatch(id);
 try{
  const started=await startGame(runtime,game,$('canvas'),{
   filesystem:disk?.filesystem,memoryGiB,quality,softwareGpu,
   hostCpus:navigator.hardwareConcurrency||2,
   restAhead:Boolean($('prefetch')?.checked),
   progress:p=>{
    if(id!==runId||crash)return;
    if(lastFrames&&p.phase!=='failed')return;
    const now=performance.now();
    if(p.phase===phase&&now-lastUpdate<100&&p.phase!=='failed')return;
    phase=p.phase;lastUpdate=now;
    const info=describeProgress(p);
    if(info.failed){
     crash=info.status;
     $('log-panel').open=true;
     appendLog('[ERRO] '+info.detail);
     say(crash);
     setOverlay({visible:true,title:info.title,detail:info.detail,progress:0});
     return;
    }
    if(lastFrames===0){
     say(info.status);
     setOverlay({visible:true,title:info.title,detail:info.detail,progress:info.progress});
    }
   },
   log:msg=>{
    if(id!==runId)return;
    appendLog(msg);
    if(!lastFrames&&/memory would not grow|unable to grow instance memory/i.test(msg)){
     memoryFailed=true;
     queueMicrotask(recover);
     return;
    }
    if(!lastFrames&&!guestFailure&&/allocate_virtual_memory out of memory for allocation/i.test(msg)){
     guestFailure=true;
     setTimeout(stopBlockedGuest,45000);
    }
    const hint=detectFatalLogHint(msg);
    if(hint&&!crash){
     say(hint);
     if(lastFrames===0)setOverlay({visible:true,title:'Aviso do runtime',detail:hint,progress:null});
    }
   },
   notice:n=>{
    if(id!==runId)return;
    appendLog('[AVISO] '+(n.text||n.name||''));
   },
   crash:c=>{
    if(id!==runId)return;
    crash=kernelOOM(c.reason)?'O kernel do gex ficou sem memória. A sessão foi encerrada.':'Falha no processo: '+(c.reason||c.name||'desconhecida');
    $('log-panel').open=true;
    appendLog('[CRASH] '+JSON.stringify(c));
    say(crash);
    if(kernelOOM(c.reason)){
     queueMicrotask(()=>{if(id===runId)finish(crash);});
     return;
    }
    setOverlay({visible:true,title:'Processo interrompido',detail:crash,progress:0});
   }
  });
  if(id!==runId){started.kill();return;}
  handle=started;
  if(memoryFailed){started.exited.catch(()=>{});recover();return;}
  $('stop').disabled=false;
  const code=await handle.exited;
  if(memoryFailed){recover();return;}
  if(id===runId)finish(crash||'Processo encerrado ('+code+').');
 }catch(e){
  if(memoryFailed&&handle&&id===runId){recover();return;}
  if(id===runId){
   appendLog('[EXCEÇÃO] '+(e?.stack||e?.message||String(e)));
   $('log-panel').open=true;
   finish(crash||e.message||'Falha ao iniciar o jogo.');
  }
 }
}
async function startExclusive(retry=false){
 if(busy||!game)return;
 if(!navigator.locks)return play(retry,compactHost?pagedSession('Web Locks indisponível'):null);
 try{
  await navigator.locks.request('nexus-windows-runtime',{ifAvailable:true},async lock=>{
   if(!lock){if(!busy)say('O jogo já está aberto em outra aba. Encerre essa sessão antes de jogar aqui.');return;}
   if(busy||!game)return;
   let disk;
   if(compactHost){
    busy=true;enable(false);
    try{disk=await sessionDisk(navigator.storage);}
    catch(e){disk=pagedSession(e.name);}
    finally{busy=false;}
   }
   // Removing the iframe can leave its exited promise pending.
   const stopped=new Promise(resolve=>{releaseSession=resolve;});
   try{await Promise.race([play(retry,disk),stopped]);}
   finally{
    if(closing)await closing;
    if(disk?.root)await clearScratch(disk.root).catch(e=>console.warn('Limpeza adiada',e.message));
   }
  });
 }catch(e){if(!busy)say(e.message);}
}
$('start').onclick=()=>startExclusive();

$('forget').onclick=async()=>{
 if(busy)return;busy=true;enable(false);
 try{await clearGame();game=null;say('Instalação local removida.');}catch(e){say(e.message);}finally{busy=false;enable(true);}
};
$('stop').onclick=()=>finish('Execução encerrada.');
$('full').onclick=()=>($('stage-frame')||$('canvas')).requestFullscreen().catch(e=>say(e.message));
$('lock-mouse').onclick=()=>{
 const frame=$('canvas')?.querySelector('iframe');
 frame?.focus({preventScroll:true});
 frame?.contentWindow?.lockPointer?.();
};
$('copy-log').onclick=async()=>{
 try{await navigator.clipboard.writeText(logLines.join('\n')||'Sem logs ainda.');say('Log copiado para a área de transferência.');}
 catch{say('Não foi possível copiar o log automaticamente.');}
};

boot().catch(e=>{say(e.message);appendLog('[BOOT] '+(e?.stack||e?.message||String(e)));const lp=$('log-panel');if(lp)lp.open=true;});
