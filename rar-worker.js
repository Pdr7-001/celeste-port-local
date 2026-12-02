import {extractRar,rarError} from './rar.js';
self.onmessage=async ({data:file})=>{
 try{
  self.postMessage({kind:'status',message:'Inicializando descompactador RAR local…'});
  const base=new URL(/\/release-[^/]+\/rar-worker\.js$/.test(new URL(import.meta.url).pathname)?'../vendor/rar/':'./vendor/rar/',import.meta.url);
  const {createExtractorFromData}=await import(new URL('unrar.mjs',base));
  const r=await fetch(new URL('unrar.wasm',base));
  if(!r.ok)throw Error('Leitor RAR indisponível. Atualize o aplicativo.');
  const wasmBinary=await r.arrayBuffer();
  self.postMessage({kind:'status',message:'Lendo estrutura do RAR…'});
  const extractor=await createExtractorFromData({data:await file.arrayBuffer(),wasmBinary});
  const entries=extractRar(extractor,(n,total)=>self.postMessage({kind:'progress',n,total}));
  self.postMessage({kind:'done',entries});
 }catch(e){self.postMessage({kind:'error',message:rarError(e)})}
};
