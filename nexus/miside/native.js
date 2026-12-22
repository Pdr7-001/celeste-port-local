import {createNativeISO} from './native-iso.mjs';
const $=id=>document.getElementById(id);
let selected=[],media=null,url=null;
const release=()=>{if(url)URL.revokeObjectURL(url);url=null;media=null;$('native-download').hidden=true;};
function status(message,state=''){const el=$('native-status');el.textContent=message;el.dataset.state=state;}
function choose(files){
 release();selected=Array.from(files);$('native-create').disabled=!selected.length;
 status(selected.length?selected.length+' arquivo(s) selecionado(s) · '+(selected.reduce((sum,f)=>sum+f.size,0)/1048576).toFixed(1)+' MiB':'Aguardando seleção.');
}
for(const id of ['native-folder','native-archive'])$(id).onchange=e=>{choose(e.target.files);e.target.value='';};
$('native-create').onclick=()=>{
 if(!selected.length)return;release();
 try{media=createNativeISO(selected);url=URL.createObjectURL(media);$('native-download').href=url;$('native-download').hidden=false;status('ISO de dados pronta · '+(media.size/1048576).toFixed(1)+' MiB. Monte em Devices → CD/DVD no v64.','ready');}
 catch(e){status(e.message,'error');}
};
addEventListener('pagehide',release);
if(!navigator.gpu)$('native-gpu').textContent='WebGPU indisponível neste navegador; aceleração 3D não confirmada.';
else navigator.gpu.requestAdapter().then(a=>{$('native-gpu').textContent=a?'WebGPU detectado. A compatibilidade do jogo ainda não foi testada.':'WebGPU sem adaptador disponível.'}).catch(()=>{$('native-gpu').textContent='Não foi possível verificar WebGPU.'});
