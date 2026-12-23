import {ZSTDDecoder} from './runtime/vendor/zstddec-stream.mjs';
const decoder=new ZSTDDecoder();
const ready=decoder.init();
self.onmessage=async({data:{id,bytes,size}})=>{
 try{
  await ready;
  const decoded=decoder.decode(bytes,size);
  if(decoded.length!==size)throw Error('Tamanho incorreto após descompressão');
  const out=decoded.slice();
  self.postMessage({id,out},[out.buffer]);
 }catch(e){self.postMessage({id,error:String(e)});}
};
