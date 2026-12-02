import {unpackZip} from './zip.js';
import {rarVersion,MAX_RAR} from './rar.js';
import {gameAssets,validateAssets} from './portable.js';

export async function unpackRar(blob,progress=()=>{},status=()=>{}){
 if(blob.size>MAX_RAR)throw Error('RAR maior que 1 GiB. Importe a pasta descompactada.');
 if(!rarVersion(new Uint8Array(await blob.slice(0,8).arrayBuffer())))throw Error('RAR inválido ou danificado.');
 const worker=new Worker(new URL('./rar-worker.js',import.meta.url),{type:'module'});
 let timer;
 try{
  return await new Promise((resolve,reject)=>{
   const fail=message=>{clearTimeout(timer);reject(Error(message))};
   const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>fail('Leitura RAR demorada. Tente importar somente Content ou a pasta descompactada.'),300000)};
   worker.onerror=e=>fail('Falha no leitor RAR: '+(e.message||'memória insuficiente'));
   worker.onmessageerror=()=>fail('Falha ao receber os recursos RAR.');
   worker.onmessage=({data})=>{
    if(data.kind==='error'){fail(data.message);return}
    if(data.kind==='status'){arm();status(data.message);return}
    if(data.kind==='progress'){arm();progress(data.n,data.total);return}
    if(data.kind==='done'){
     clearTimeout(timer);
     try{
      const files=data.entries.map(({path,blob})=>{const f=new File([blob],path.split('/').pop());Object.defineProperty(f,'webkitRelativePath',{value:path});return f});
      resolve(validateAssets(gameAssets(files)));
     }catch(e){reject(e)}
    }
   };
   arm();worker.postMessage(blob);
  });
 }finally{clearTimeout(timer);worker.terminate()}
}
export async function unpackArchive(blob,progress=()=>{},status=()=>{}){
 if(!blob||blob.size===0)throw Error('Selecione um ZIP ou RAR válido.');
 const head=new Uint8Array(await blob.slice(0,8).arrayBuffer());
 const version=rarVersion(head);
 if(version){status('RAR '+version+' detectado.');return unpackRar(blob,progress,status)}
 if(head[0]===80&&head[1]===75)return unpackZip(blob,progress);
 throw Error('Formato não reconhecido. Selecione um ZIP ou RAR 4/5.');
}
