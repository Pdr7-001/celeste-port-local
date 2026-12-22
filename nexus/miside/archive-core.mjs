// Adapted from the hub's ZIP/RAR readers, with Unity build selection.
export const MiB=1024*1024, MAX_RAR=1024*MiB, MAX_ZIP=0xffffffff, MAX_ENTRY=1536*MiB, MAX_TOTAL=2048*MiB, MAX_FILES=20000;
export const safePath=name=>{
 const p=String(name).replaceAll('\\','/');
 return !p.includes('\0')&&!p.includes(':')&&!p.split('/').some(x=>!x||x==='.'||x==='..')?p:null;
};
export function selectEntries(entries){
 if(entries.length>MAX_FILES)throw Error('Arquivo contém mais de 20 mil entradas.');
 const map=new Map(), lower=new Set();
 for(const entry of entries){
  const path=safePath(entry.name);if(!path||entry.directory)continue;
  if(lower.has(path.toLowerCase()))throw Error('Arquivos duplicados: '+path);
  lower.add(path.toLowerCase());map.set(path,{...entry,path});
 }
 const paths=[...map.keys()], loaders=paths.filter(p=>p.endsWith('.loader.js'));
 if(!loaders.length){
  if(paths.some(p=>/\.exe$|(^|\/)UnityPlayer\.dll$/i.test(p)))throw Error('Instalação Windows detectada no arquivo. ZIP/RAR não converte EXE ou DLL em WebGL.');
  throw Error('Arquivo sem .loader.js de uma build Unity WebGL.');
 }
 if(loaders.length!==1)throw Error('Selecione somente uma build WebGL.');
 if(paths.some(p=>/(^|\/)StreamingAssets\//i.test(p)))throw Error('Build com StreamingAssets externos ainda não suportada.');
 const stem=loaders[0].slice(0,-'.loader.js'.length), selected=[];let total=0;
 for(const suffix of ['.loader.js','.framework.js','.data','.wasm']){
  const p=stem+suffix, e=map.get(p);
  if(!e){
   if(paths.some(x=>x.startsWith(p+'.')))throw Error('Build WebGL comprimida internamente. Exporte com Compression Format Disabled.');
   throw Error('Arquivo obrigatório ausente: '+p);
  }
  if(e.encrypted)throw Error('Arquivo protegido por senha. Descompacte localmente.');
  if(!Number.isSafeInteger(e.size)||e.size<=0||e.size>MAX_ENTRY||total+e.size>MAX_TOTAL)throw Error('Build excede os limites de 1,5 GiB por arquivo ou 2 GiB no total.');
  total+=e.size;selected.push(e);
 }
 return selected;
}
export function localFile(path,blob){
 const f=new File([blob],path.split('/').pop());Object.defineProperty(f,'webkitRelativePath',{value:path});return f;
}
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i&1)?(0xedb88320^(i>>>1)):(i>>>1);return i>>>0;});
export function updateCRC(crc,bytes){for(const b of bytes)crc=crcTable[(crc^b)&255]^(crc>>>8);return crc>>>0;}
export function crc32(bytes){return (updateCRC(0xffffffff,bytes)^0xffffffff)>>>0;}
export function extractRarBuild(extractor,progress=()=>{},selector=selectEntries){
 const list=extractor.getFileList(), flags=list.arcHeader.flags;
 if(flags.volume)throw Error('RAR dividido em partes. Descompacte todas as partes localmente.');
 if(flags.headerEncrypted)throw Error('RAR protegido por senha. Descompacte localmente.');
 const entries=[];
 for(const h of list.fileHeaders){if(entries.length>=MAX_FILES)throw Error('RAR contém mais de 20 mil entradas.');entries.push({name:h.name,size:h.unpSize,directory:h.flags.directory,encrypted:h.flags.encrypted});}
 const selected=new Map(selector(entries).map(e=>[e.name,e])), output=[],seen=new Set();
 progress(0,selected.size);
 // node-unrar-js accepts a predicate on FileHeader and preserves archive paths.
 for(const {fileHeader:h,extraction} of extractor.extract({files:h=>selected.has(h.name)}).files){
  const spec=selected.get(h.name);if(!spec)continue;
  if(seen.has(h.name)||!(extraction instanceof Uint8Array)||extraction.byteLength!==spec.size)throw Error('Extração RAR incompleta: '+spec.path);
  seen.add(h.name);output.push({path:spec.path,blob:new Blob([extraction])});progress(output.length,selected.size);
 }
 if(output.length!==selected.size)throw Error('Extração RAR incompleta.');
 return output;
}
