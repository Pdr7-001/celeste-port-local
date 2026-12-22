import {extractRarBuild} from './archive-core.mjs';
import {rarError} from '../../rar.js';
import {selectUnityEntries} from '../unity/archive-selection.mjs';
import {selectWindowsEntries} from '../windows/package.mjs';
self.onmessage=async({data:{file,mode}})=>{
 try{
  self.postMessage({kind:'status',message:'Inicializando descompactador RAR local…'});
  const base=new URL('../../vendor/rar/',import.meta.url);
  const {createExtractorFromData}=await import(new URL('unrar.mjs',base));
  const r=await fetch(new URL('unrar.wasm',base));if(!r.ok)throw Error('Descompactador RAR indisponível.');
  const extractor=await createExtractorFromData({data:await file.arrayBuffer(),wasmBinary:await r.arrayBuffer()});
  const entries=extractRarBuild(extractor,(n,total)=>self.postMessage({kind:'progress',n,total}),mode==='unity'?selectUnityEntries:mode==='windows'?selectWindowsEntries:undefined);
  self.postMessage({kind:'done',entries});
 }catch(e){self.postMessage({kind:'error',message:rarError(e)})}
};
