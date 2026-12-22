import {MAX_RAR,localFile} from './archive-core.mjs';
import {unpackZipBuild} from './zip.mjs';
import {rarVersion} from '../../rar.js';
import {selectUnityEntries} from '../unity/archive-selection.mjs';
import {selectWindowsEntries} from '../windows/package.mjs';
export async function unpackArchive(file,{progress=()=>{},status=()=>{},signal,mode='webgl'}={}){
 if(!file?.size)throw Error('Selecione um ZIP ou RAR válido.');
 signal?.throwIfAborted();
 const head=new Uint8Array(await file.slice(0,8).arrayBuffer()), version=rarVersion(head);
 if(!version){
  if(head[0]===80&&head[1]===75){status('ZIP detectado. Verificando diretório…');return unpackZipBuild(file,progress,signal,mode==='unity'?selectUnityEntries:mode==='windows'?selectWindowsEntries:undefined);}
  throw Error('Formato não reconhecido. Selecione ZIP ou RAR 4/5.');
 }
 if(file.size>MAX_RAR)throw Error('RAR maior que 1 GiB. Descompacte e selecione a pasta.');
 status('RAR '+version+' detectado.');signal?.throwIfAborted();
 const worker=new Worker(new URL('./rar-worker.mjs',import.meta.url),{type:'module'});let timer,abort;
 try{
  return await new Promise((resolve,reject)=>{
   const fail=message=>reject(Error(message));
   const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>fail('Tempo de leitura RAR excedido.'),300000);};
   abort=()=>reject(signal.reason||new DOMException('Cancelado','AbortError'));
   signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return;}
   worker.onerror=e=>fail(e.message||'Falha no leitor RAR.');
   worker.onmessageerror=()=>fail('Falha ao receber os arquivos RAR.');
   worker.onmessage=({data})=>{
    if(data.kind==='error')return fail(data.message);
    arm();
    if(data.kind==='status')status(data.message);
    if(data.kind==='progress')progress(data.n,data.total);
    if(data.kind==='done')try{resolve(data.entries.map(({path,blob})=>localFile(path,blob)))}catch(e){reject(e)}
   };
   arm();worker.postMessage({file,mode});
  });
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);worker.terminate();}
}
