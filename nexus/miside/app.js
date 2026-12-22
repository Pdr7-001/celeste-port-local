import {inspectBuild} from './build.mjs';
const $=id=>document.getElementById(id);
let build=null, frame=null, generation=0, timer;
function status(text,state=''){ $('status').textContent=text;$('status').dataset.state=state; }
function stop(){clearTimeout(timer);frame?.remove();frame=null;$('stage').hidden=true;$('setup').hidden=false;$('launch').disabled=!build;}
async function select(files){
 const token=++generation;build=null;$('launch').disabled=true;$('details').replaceChildren();status('Verificando os arquivos…');
 try{const result=await inspectBuild(files);if(token!==generation)return;build=result;for(const file of Object.values(build.files)){const li=document.createElement('li');li.textContent=file.name+' · '+(file.size/1048576).toFixed(2)+' MiB';$('details').append(li)}status('Arquivos reconhecidos. A compatibilidade só será confirmada ao iniciar.','ready');$('launch').disabled=false;}
 catch(e){if(token===generation)status(e.message,'error');}
}
for(const id of ['folder','files'])$(id).onchange=e=>{select(Array.from(e.target.files));e.target.value='';};
$('launch').onclick=()=>{
 if(!build||frame)return;
 if(!document.createElement('canvas').getContext('webgl2')||typeof WebAssembly!=='object'){status('WebGL 2 ou WebAssembly indisponível.','error');return;}
 $('setup').hidden=true;$('stage').hidden=false;$('runtime-status').textContent='Preparando runtime…';
 frame=document.createElement('iframe');frame.title='Unity WebGL isolado';frame.setAttribute('sandbox','allow-scripts allow-pointer-lock');frame.setAttribute('allow','fullscreen; gamepad; autoplay');frame.allowFullscreen=true;frame.src='frame.html';$('frame').append(frame);
 timer=setTimeout(()=>{if(frame)$('runtime-status').textContent='Tempo de inicialização excedido. Encerre e verifique a build.'},120000);
};
window.addEventListener('message',e=>{
 if(!frame||e.source!==frame.contentWindow||e.origin!=='null'||!e.data)return;
 const message=e.data;
 if(message.type==='ready'){frame.contentWindow.postMessage({type:'start',name:build.name,files:build.files},'*');}
 if(message.type==='progress')$('runtime-status').textContent='Carregando: '+Math.round(Math.max(0,Math.min(1,Number(message.value)||0))*100)+'%';
 if(message.type==='running'||message.type==='error'){clearTimeout(timer);$('runtime-status').textContent=message.type==='running'?'Instância Unity inicializada.':String(message.message).slice(0,500);}
});
$('stop').onclick=stop;$('full').onclick=()=>{const element=$('frame');if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else element.requestFullscreen?.().catch(()=>{$('runtime-status').textContent='Tela cheia indisponível.'});};
