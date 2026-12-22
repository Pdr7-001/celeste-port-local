import {inspectUnity} from './inspect.mjs';
import {className} from './serialized.mjs';
import {unpackArchive} from '../miside/archive.mjs';
const $=id=>document.getElementById(id);
let token=0,controller=null;
function render(id,rows){$(id).replaceChildren(...rows.map(s=>{const el=document.createElement('div');el.textContent=s;return el}))}
async function run(files,archive=false){
 controller?.abort();controller=new AbortController();const signal=controller.signal,t=++token;
 $('output').hidden=true;$('status').textContent='Analisando…';
 try{
  if(archive)files=await unpackArchive(files[0],{mode:'unity',signal,status:s=>{if(t===token)$('status').textContent=s},progress:(n,k)=>{if(t===token)$('status').textContent='Extraindo '+n+'/'+k}});
  const result=await inspectUnity(files,(n,k)=>{if(t===token)$('status').textContent='Lendo '+n+'/'+k});if(t!==token)return;
  $('summary').textContent=result.versions.join(', ')+' · '+result.files.length+' arquivos serializados · '+result.objects.toLocaleString('pt-BR')+' objetos';
  render('classes',Object.entries(result.counts).sort((a,b)=>b[1]-a[1]).map(([id,n])=>className(Number(id))+' · '+n));
  render('files',result.files.map(f=>f.path+' · '+f.objects+' objetos · '+f.externals+' dependências · TypeTree '+(f.typeTree?'presente':'ausente')));
  render('binaries',[...result.binaries.map(f=>f.path+' · '+f.architecture),result.metadata?'IL2CPP metadata v'+result.metadata.version:'Metadados IL2CPP não identificados']);
  render('errors',result.errors.map(f=>f.path+' — '+f.message));
  $('output').hidden=false;$('status').textContent='Índice concluído. Nenhuma lógica de jogo executada.';
 }catch(e){if(t===token)$('status').textContent=e.message;}
}
for(const id of ['folder','archive'])$(id).onchange=e=>{if(e.target.files.length)run(Array.from(e.target.files),id==='archive');e.target.value='';};
