// Generic, local RAR resource filtering; no game resources are included.
const MiB=1024*1024;
export const MAX_RAR=1024*MiB;
export function rarVersion(bytes){
 const common=[0x52,0x61,0x72,0x21,0x1a,0x07];
 if(!common.every((byte,i)=>bytes[i]===byte))return null;
 if(bytes[6]===0)return 4;
 if(bytes[6]===1&&bytes[7]===0)return 5;
 return null;
}
export function rarResourcePath(name){
 const p=String(name).replaceAll('\\','/');
 if(p.includes('\0')||p.includes(':')||p.split('/').some(x=>!x||x==='.'||x==='..'))return null;
 return /(?:^|\/)Content\/(?:Maps\/.*\.bin|Graphics\/.*\.(?:meta|data|xml)|Dialog\/.*\.txt)$/i.test(p)?p:null;
}
export function selectRar(list){
 const flags=list.arcHeader.flags;
 if(flags.volume)throw Error('RAR dividido em partes. Descompacte todas as partes e importe a pasta.');
 if(flags.headerEncrypted)throw Error('RAR protegido por senha. Descompacte localmente e importe a pasta.');
 let count=0,total=0;
 const selected=new Map(),paths=new Set();
 for(const h of list.fileHeaders){
  if(++count>20000)throw Error('RAR contém mais de 20 mil entradas.');
  if(h.flags.directory)continue;
  const path=rarResourcePath(h.name);if(!path)continue;
  if(h.flags.encrypted)throw Error('RAR protegido por senha. Descompacte localmente e importe a pasta.');
  const size=h.unpSize;
  if(!Number.isSafeInteger(size)||size<0||size>96*MiB||total+size>768*MiB)throw Error('Recursos RAR excedem os limites de 96 MiB por arquivo ou 768 MiB no total.');
  if(paths.has(path.toLowerCase()))throw Error('Arquivos duplicados no RAR: '+path);
  paths.add(path.toLowerCase());total+=size;selected.set(h.name,{path,size});
 }
 if(![...selected.values()].some(e=>/(?:^|\/)Content\/Maps\/.*\.bin$/i.test(e.path)&&e.size>0))throw Error('RAR sem Content/Maps. Selecione o arquivo da sua instalação.');
 return selected;
}
export function extractRar(extractor,progress=()=>{}){
 const selected=selectRar(extractor.getFileList()),entries=[],seen=new Set();
 progress(0,selected.size);
 for(const {fileHeader:h,extraction} of extractor.extract({files:h=>selected.has(h.name)}).files){
  const spec=selected.get(h.name);if(!spec||h.flags.directory)continue;
  if(seen.has(h.name)||!(extraction instanceof Uint8Array)||extraction.byteLength!==spec.size)throw Error('Extração RAR incompleta: '+spec.path);
  seen.add(h.name);entries.push({path:spec.path,blob:new Blob([extraction])});
  if(entries.length%20===0||entries.length===selected.size)progress(entries.length,selected.size);
 }
 if(entries.length!==selected.size)throw Error('Extração RAR incompleta: '+entries.length+' de '+selected.size+' recursos.');
 return entries;
}
export function rarError(e){
 const reason=String(e?.reason??'');
 if(/PASSWORD/.test(reason))return 'RAR protegido por senha. Descompacte localmente e importe a pasta.';
 if(/BAD_ARCHIVE|BAD_DATA|UNKNOWN_FORMAT|MISSING/.test(reason))return 'RAR danificado ou incompleto. Verifique o arquivo.';
 return e?.message||String(e);
}
