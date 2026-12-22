import {findBuildEntries,MAX_FILES,MAX_ENTRY,MAX_TOTAL,safePath} from './archive-core.mjs';
const pathOf=f=>String(f.webkitRelativePath||f.name).replaceAll('\\','/');
export async function unpackResource(file,compression,{signal,limit=MAX_ENTRY}={}){
 signal?.throwIfAborted();
 if(!file.size)throw Error('Arquivo vazio: '+file.name);
 if(!compression){
  if(file.size>limit)throw Error('Build excede os limites de tamanho.');
  return file;
 }
 let transform;
 try{transform=new DecompressionStream(compression);}
 catch{throw Error('Este navegador não suporta descompressão '+compression+'.');}
 const reader=file.stream().pipeThrough(transform).getReader(),chunks=[];let bytes=0;
 const cancel=()=>{reader.cancel(signal.reason).catch(()=>{});};
 signal?.addEventListener('abort',cancel,{once:true});
 try{
  while(true){
   signal?.throwIfAborted();
   const {done,value}=await reader.read();
   signal?.throwIfAborted();if(done)break;
   bytes+=value.byteLength;
   if(bytes>limit)throw Error('Build excede os limites de tamanho após descompressão.');
   chunks.push(value);
  }
  if(!bytes)throw Error('Arquivo descomprimido vazio: '+file.name);
  const suffix=compression==='gzip'?'.gz':'.br';
  return new File(chunks,file.name.slice(0,-suffix.length));
 }catch(e){
  if(signal?.aborted)throw signal.reason;
  if(e instanceof TypeError||e?.code==='Z_DATA_ERROR')throw Error('Dados '+compression+' inválidos: '+file.name);
  throw e;
 }finally{
  signal?.removeEventListener('abort',cancel);
  await reader.cancel().catch(()=>{});reader.releaseLock();
 }
}
export async function inspectBuild(files,{signal,progress=()=>{}}={}){
 const list=Array.from(files||[]),map=new Map(),lower=new Set();
 if(!list.length)throw Error('Nenhum arquivo selecionado.');
 if(list.length>MAX_FILES)throw Error('Mais de 20 mil arquivos.');
 for(const f of list){
  const p=safePath(pathOf(f));if(!p)throw Error('Caminho inválido.');
  if(lower.has(p.toLowerCase()))throw Error('Arquivos duplicados: '+p);
  lower.add(p.toLowerCase());map.set(p,f);
 }
 const {stem,selected}=findBuildEntries(map),normalized={};let total=0;
 for(const [key,{entry,compression}] of Object.entries(selected)){
  signal?.throwIfAborted();
  progress(compression?'Descomprimindo '+entry.name+'…':'Verificando '+entry.name+'…');
  const file=await unpackResource(entry,compression,{signal,limit:Math.min(MAX_ENTRY,MAX_TOTAL-total)});
  normalized[key]=file;total+=file.size;
 }
 const bytes=new Uint8Array(await normalized.code.slice(0,8).arrayBuffer());
 if(bytes.length!==8||![0,97,115,109,1,0,0,0].every((v,i)=>bytes[i]===v))throw Error('Cabeçalho WebAssembly inválido.');
 const loader=await normalized.loader.slice(0,8*1024*1024).text();
 if(!/\bcreateUnityInstance\b/.test(loader))throw Error('Loader Unity moderno não reconhecido.');
 signal?.throwIfAborted();
 return Object.freeze({name:stem.split('/').pop(),files:Object.freeze(normalized)});
}
