// ZIP clássico, métodos stored e deflate; só recursos usados pelo port.
import {gameAssets,validateAssets} from './portable.js';
const MAX_ARCHIVE=1024*1024*1024, MAX_TOTAL=768*1024*1024, MAX_ENTRY=96*1024*1024;
const fail=s=>{throw Error(s);};
export function zipEntries(buffer){
 const v=new DataView(buffer), n=v.byteLength, u16=o=>v.getUint16(o,true),u32=o=>v.getUint32(o,true);
 if(n<22||n>MAX_ARCHIVE)fail('ZIP inválido ou maior que 1 GiB.');
 let e=-1;for(let i=n-22;i>=Math.max(0,n-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===n){e=i;break;}
 if(e<0)fail('Arquivo não é ZIP válido. RAR/7z não são suportados.');
 const count=u16(e+10),size=u32(e+12),start=u32(e+16);
 if(u16(e+4)||u16(e+6)||u16(e+8)!==count||count===65535||start+size>e||count>20000)fail('ZIP dividido, ZIP64 ou diretório inválido.');
 const dec=new TextDecoder('utf-8',{fatal:true}), result=[],seen=new Set();let p=start,total=0;
 for(let i=0;i<count;i++){
  if(p+46>start+size||u32(p)!==0x02014b50)fail('Diretório ZIP danificado.');
  const flags=u16(p+8),method=u16(p+10),crc=u32(p+16),compressed=u32(p+20),length=u32(p+24),nl=u16(p+28),xl=u16(p+30),cl=u16(p+32),off=u32(p+42);
  if(p+46+nl+xl+cl>start+size)fail('Nome ZIP inválido.');
  let name;try{name=dec.decode(new Uint8Array(buffer,p+46,nl));}catch{p+=46+nl+xl+cl;continue;}
  p+=46+nl+xl+cl;
  if(name.includes('\\')||name.includes('\0')||name.includes(':')||name.split('/').some(x=>x==='.'||x==='..'||!x))continue;
  if(!/(?:^|\/)Content\/(?:Maps\/.*\.bin|Graphics\/.*\.(?:meta|data|xml)|Dialog\/.*\.txt)$/i.test(name))continue;
  if(seen.has(name.toLowerCase()))fail('Arquivos duplicados no ZIP.');seen.add(name.toLowerCase());
  if(flags&1||![0,8].includes(method)||length>MAX_ENTRY||compressed>MAX_ARCHIVE||total+length>MAX_TOTAL)fail('ZIP protegido, método não suportado ou recursos grandes demais.');
  if(off+30>start||u32(off)!==0x04034b50||u16(off+8)!==method||(u16(off+6)&1))fail('Cabeçalho ZIP inválido.');
  const data=off+30+u16(off+26)+u16(off+28);
  if(data+compressed>start||(method===0&&compressed!==length))fail('Dados ZIP truncados.');
  total+=length;result.push({name,method,crc,compressed,length,data});
 }
 if(p!==start+size)fail('Diretório ZIP inconsistente.');
 return result;
}
const table=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i&1)?(0xedb88320^(i>>>1)):(i>>>1);return i>>>0;});
export function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
export async function unpackZip(blob,progress=()=>{}){
 if(blob.size>MAX_ARCHIVE)fail('ZIP maior que 1 GiB.');
 const buffer=await blob.arrayBuffer(), entries=zipEntries(buffer), files=[];
 if(!entries.some(e=>/(?:^|\/)Content\/Maps\/.*\.bin$/i.test(e.name)))fail('ZIP sem Content/Maps. Selecione o ZIP da sua instalação.');
 for(const e of entries){
  let bytes=new Uint8Array(buffer,e.data,e.compressed);
  if(e.method===8){
   if(typeof DecompressionStream!=='function')fail('Navegador sem descompressão ZIP. Use Chrome, Edge ou Brave atualizados.');
   const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
   const chunks=[];let size=0;try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>e.length)fail('Tamanho descompactado inválido.');chunks.push(r.value);}}finally{await reader.cancel().catch(()=>{});}
   if(size!==e.length)fail('Arquivo ZIP incompleto.');
   bytes=new Uint8Array(size);let o=0;for(const c of chunks){bytes.set(c,o);o+=c.length;}
  }
  if(bytes.length!==e.length||crc32(bytes)!==e.crc)fail('Falha de integridade ZIP: '+e.name);
  const f=new File([bytes],e.name.split('/').pop());Object.defineProperty(f,'webkitRelativePath',{value:e.name});files.push(f);
  progress(files.length,entries.length);
 }
 return validateAssets(gameAssets(files));
}
