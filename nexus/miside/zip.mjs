import {MAX_ZIP,MAX_FILES,MiB,selectEntries,localFile,updateCRC} from './archive-core.mjs';
const view=bytes=>new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
const read=async (blob,start,len)=>new Uint8Array(await blob.slice(start,start+len).arrayBuffer());
const check=signal=>signal?.throwIfAborted();
export async function zipDirectory(blob,signal){
 const n=blob.size;if(n<22||n>MAX_ZIP)throw Error('ZIP inválido ou maior que 4 GiB (ZIP64 não suportado).');
 const tailStart=Math.max(0,n-65557), tail=await read(blob,tailStart,n-tailStart), v=view(tail);
 let e=-1;for(let i=tail.length-22;i>=0;i--)if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===tail.length){e=i;break;}
 if(e<0)throw Error('Diretório ZIP não encontrado.');
 const count=v.getUint16(e+10,true), size=v.getUint32(e+12,true), start=v.getUint32(e+16,true);
 if(v.getUint16(e+4,true)||v.getUint16(e+6,true)||v.getUint16(e+8,true)!==count||count>MAX_FILES||size>64*MiB||start+size>tailStart+e)throw Error('ZIP64, dividido em partes ou diretório ZIP inválido.');
 check(signal);const central=await read(blob,start,size), d=view(central), dec=new TextDecoder('utf-8',{fatal:true}), entries=[];let p=0;
 for(let i=0;i<count;i++){
  if(p+46>size||d.getUint32(p,true)!==0x02014b50)throw Error('Diretório ZIP danificado.');
  const flags=d.getUint16(p+8,true),method=d.getUint16(p+10,true),crc=d.getUint32(p+16,true),compressed=d.getUint32(p+20,true),length=d.getUint32(p+24,true),nl=d.getUint16(p+28,true),xl=d.getUint16(p+30,true),cl=d.getUint16(p+32,true),off=d.getUint32(p+42,true);
  if(p+46+nl+xl+cl>size||d.getUint16(p+34,true))throw Error('Entrada ZIP inválida ou multipart.');
  let name;try{name=dec.decode(central.subarray(p+46,p+46+nl));}catch{throw Error('Nome ZIP não é UTF-8 válido.');}
  p+=46+nl+xl+cl;
  entries.push({name,size:length,compressed,method,crc,off,flags,encrypted:!!(flags&1),directory:name.endsWith('/')});
 }
 if(p!==size)throw Error('Diretório ZIP inconsistente.');
 return {entries,start};
}
export async function unpackZipBuild(blob,progress=()=>{},signal,selector=selectEntries){
 const {entries,start}=await zipDirectory(blob,signal), selected=selector(entries), files=[];
 progress(0,selected.length);
 for(const e of selected){
  check(signal);
  if(![0,8].includes(e.method)||e.compressed===0xffffffff||e.off+30>start||e.method===0&&e.compressed!==e.size)throw Error('Método ZIP não suportado ou cabeçalho inválido: '+e.path);
  const header=view(await read(blob,e.off,30));
  if(header.getUint32(0,true)!==0x04034b50||header.getUint16(8,true)!==e.method||header.getUint16(6,true)!==e.flags)throw Error('Cabeçalho ZIP inconsistente.');
  const nl=header.getUint16(26,true), xl=header.getUint16(28,true), data=e.off+30+nl+xl;
  if(data+e.compressed>start)throw Error('Dados ZIP truncados.');
  const localName=new TextDecoder('utf-8',{fatal:true}).decode(await read(blob,e.off+30,nl));
  if(localName!==e.name)throw Error('Nome ZIP inconsistente.');
  let stream=blob.slice(data,data+e.compressed).stream();
  if(e.method===8){if(typeof DecompressionStream!=='function')throw Error('Navegador sem descompressão ZIP.');stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));}
  const reader=stream.getReader(), chunks=[];let length=0, crc=0xffffffff;
  try{while(true){check(signal);const r=await reader.read();if(r.done)break;length+=r.value.length;if(length>e.size)throw Error('Tamanho descompactado inválido.');crc=updateCRC(crc,r.value);chunks.push(r.value);}}finally{await reader.cancel().catch(()=>{});}
  if(length!==e.size||((crc^0xffffffff)>>>0)!==e.crc)throw Error('Falha de integridade ZIP: '+e.path);
  files.push(localFile(e.path,new Blob(chunks)));progress(files.length,selected.length);
 }
 return files;
}
