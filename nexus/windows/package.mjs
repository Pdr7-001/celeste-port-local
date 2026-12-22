import {safePath,MAX_FILES,MAX_ENTRY,MAX_TOTAL} from '../miside/archive-core.mjs';
const fold=s=>s.toLowerCase();
const validPart=s=>!/[<>:"|?*\x00-\x1f]/.test(s)&&!/[. ]$/.test(s)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s);
export function selectWindowsEntries(entries){
 if(entries.length>MAX_FILES)throw Error('Mais de 20 mil arquivos.');
 const map=new Map();
 for(const e of entries){
  if(e.directory)continue;
  const p=safePath(e.name);
  if(!p||!p.split('/').every(validPart))throw Error('Caminho Windows inválido: '+e.name);
  const k=fold(p);if(map.has(k))throw Error('Caminho duplicado: '+p);
  map.set(k,{...e,path:p});
 }
 for(const k of map.keys()){const parts=k.split('/');while(parts.length>1){parts.pop();if(map.has(parts.join('/')))throw Error('Conflito entre pasta e arquivo.');}}
 const candidates=[...map.entries()].filter(([k])=>{
  if(!k.endsWith('.exe'))return false;
  const root=k.slice(0,k.lastIndexOf('/')+1),data=k.slice(0,-4)+'_data/';
  return map.has(root+'unityplayer.dll')&&[...map.keys()].some(p=>p.startsWith(data));
 });
 if(candidates.length!==1)throw Error(candidates.length?'Mais de um jogo Unity. Escolha uma instalação.':'Não encontrei EXE, UnityPlayer.dll e pasta _Data correspondentes.');
 const [key,exe]=candidates[0], root=key.slice(0,key.lastIndexOf('/')+1);
 let total=0;
 return [...map.entries()].filter(([k])=>k.startsWith(root)).map(([k,e])=>{
  if(e.encrypted)throw Error('Arquivo protegido por senha.');
  if(!Number.isSafeInteger(e.size)||e.size<0||e.size>MAX_ENTRY||(total+=e.size)>MAX_TOTAL)throw Error('Instalação excede 2 GiB ou arquivo excede 1,5 GiB.');
  return {...e,relative:e.path.slice(root.length),executable:k===key};
 });
}
export async function peMachine(blob){
 if(blob.size<64)throw Error('Executável PE truncado.');
 const h=new DataView(await blob.slice(0,64).arrayBuffer());
 if(h.getUint16(0,true)!==0x5a4d)throw Error('Cabeçalho MZ inválido.');
 const p=h.getUint32(60,true);
 if(p<64||p+26>blob.size)throw Error('Cabeçalho PE fora do arquivo.');
 const d=new DataView(await blob.slice(p,p+26).arrayBuffer());
 if(d.getUint32(0,true)!==0x4550||d.getUint16(20,true)<2)throw Error('Cabeçalho PE inválido.');
 const m=d.getUint16(4,true),magic=d.getUint16(24,true);
 if((m!==0x8664||magic!==0x20b)&&(m!==0x14c||magic!==0x10b))throw Error('Arquitetura PE não suportada.');
 return m;
}
export async function prepareWindows(files){
 const selected=selectWindowsEntries(Array.from(files,f=>({name:f.webkitRelativePath||f.name,size:f.size,blob:f})));
 const entry=selected.find(e=>e.executable), player=selected.find(e=>fold(e.relative)==='unityplayer.dll');
 const machine=await peMachine(entry.blob);
 if(machine!==await peMachine(player.blob))throw Error('EXE e UnityPlayer.dll têm arquiteturas diferentes.');
 const assembly=selected.find(e=>fold(e.relative)==='gameassembly.dll');
 if(assembly&&machine!==await peMachine(assembly.blob))throw Error('GameAssembly.dll incompatível.');
 return {entry:entry.relative,machine,files:Object.fromEntries(selected.map(e=>[e.relative,e.blob])),count:selected.length,size:selected.reduce((n,e)=>n+e.size,0)};
}
