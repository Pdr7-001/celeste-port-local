import {unpackArchive} from '../miside/archive.mjs';
import {prepareWindows} from './package.mjs';
import {startGame} from './adapter.mjs';
import {saveGame,restoreGame,clearGame} from './local-library.mjs';
const $=id=>document.getElementById(id);
const say=s=>$('status').textContent=s;
let game,handle,busy=false,runtime,crash='',runId=0;
const enable=v=>{for(const id of ['folder','archive'])$(id).disabled=!v;$('start').disabled=!v||!game;$('forget').disabled=!v||!game;};
async function boot(){
 if(!crossOriginIsolated){
  if(window.top!==window.self)throw Error('Abra esta página diretamente.');
  if(!navigator.serviceWorker)throw Error('Navegador sem suporte a isolamento.');
  if(sessionStorage.getItem('nexus-win-isolation'))throw Error('O isolamento de processos não foi ativado.');
  await navigator.serviceWorker.register('./isolate.js');
  await navigator.serviceWorker.ready;
  sessionStorage.setItem('nexus-win-isolation','1');location.reload();return;
 }
 sessionStorage.removeItem('nexus-win-isolation');
 if(!navigator.gpu||!await navigator.gpu.requestAdapter())throw Error('WebGPU indisponível. Use navegador com aceleração gráfica.');
 const url=new URL('runtime/site/windemo.mjs',location.href);
 const check=await fetch(new URL('runtime/nexus-runtime.json',location.href),{cache:'no-cache'});
 if(!check.ok||!(await check.json()).nexusDirect)throw Error('Pacote gex ainda não montado.');
 runtime=(await import(url.href)).start;
 try{const cached=await restoreGame();if(cached)game=await prepareWindows(cached);}catch(e){console.warn('Biblioteca local indisponível:',e.message);}
 enable(true);say(game?game.entry+' • instalação local recuperada.':'Selecione a pasta, ZIP ou RAR do jogo.');
}
async function load(files,archive){
 if(busy)return;busy=true;game=null;enable(false);
 try{
  const list=archive?await unpackArchive(files[0],{mode:'windows',status:say,progress:(n,t)=>say('Extraindo '+n+' / '+t)}):files;
  game=await prepareWindows(list);let saved=false;try{await saveGame(game);saved=true;}catch(e){console.warn('Não foi possível guardar localmente:',e.message);}say(game.entry+' • '+game.count+' arquivos • '+Math.round(game.size/1048576)+' MiB. '+(saved?'Guardado neste navegador.':'Pronto nesta sessão.'));
 }catch(e){say(e.message)}finally{busy=false;enable(true)}
}
for(const id of ['folder','archive'])$(id).onchange=e=>{const files=[...e.target.files];e.target.value='';if(files.length)load(files,id==='archive')};
function finish(s){++runId;try{handle?.kill()}finally{handle=null;$('canvas').replaceChildren();$('stage').hidden=true;busy=false;enable(true);say(s)}}
$('start').onclick=async()=>{
 if(busy||!game)return;const id=++runId;busy=true;enable(false);crash='';$('stage').hidden=false;$('stop').disabled=true;
 try{
  handle=await startGame(runtime,game,$('canvas'),{progress:p=>{if(id===runId&&!crash)say(p.phase==='download'?'Carregando runtime: '+Math.round((p.download?.done||0)/1048576)+' MiB':p.phase==='ready'?'Janela aberta. Aguardando jogo.':'Inicializando runtime...')},crash:c=>{if(id!==runId)return;crash='Falha no processo: '+(c.reason||c.name||'desconhecida');say(crash)}});
  $('stop').disabled=false;
  const code=await handle.exited;if(id===runId)finish(crash||'Processo encerrado ('+code+').');
 }catch(e){if(id===runId)finish(crash||e.message)}
};
$('forget').onclick=async()=>{if(busy)return;busy=true;enable(false);try{await clearGame();game=null;say('Instalação local removida.');}catch(e){say(e.message)}finally{busy=false;enable(true)}};
$('stop').onclick=()=>finish('Execução encerrada.');
$('full').onclick=()=> $('canvas').requestFullscreen().catch(e=>say(e.message));
window.addEventListener('resize',()=>handle?.resize());
boot().catch(e=>say(e.message));
