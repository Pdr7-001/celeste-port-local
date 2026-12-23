import * as upstream from './runtime/site/lazy-source.mjs?v=18';
let files=[];
export async function init(ctx){
 files=ctx.data.local;
 return upstream.init(ctx);
}
export async function read(key,offset,length){
 if(!key.startsWith('nexus-local:'))return upstream.read(key,offset,length);
 const id=key.slice('nexus-local:'.length);
 const file=/^(0|[1-9]\d*)$/.test(id)?files[Number(id)]:null;
 if(!(file instanceof Blob)||!Number.isSafeInteger(offset)||offset<0||
    !Number.isSafeInteger(length)||length<0||length>file.size-offset)
  throw new RangeError('Intervalo de arquivo local inválido');
 const bytes=new Uint8Array(await file.slice(offset,offset+length).arrayBuffer());
 if(bytes.length!==length)throw Error('Leitura local incompleta');
 return bytes;
}
