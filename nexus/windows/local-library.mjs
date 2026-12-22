// Local browser storage only; nothing is sent over the network.
function db(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('nexus-windows-local',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('games');
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
 });
}
async function transact(mode,op){
 const d=await db();
 try{return await new Promise((resolve,reject)=>{
  const t=d.transaction('games',mode),r=op(t.objectStore('games'));
  t.oncomplete=()=>resolve(r.result);t.onabort=()=>reject(t.error||Error('Armazenamento local cancelado.'));t.onerror=()=>reject(t.error||r.error);
 });}finally{d.close()}
}
export const saveGame=game=>transact('readwrite',s=>s.put({files:Object.entries(game.files)},'last'));
export const clearGame=()=>transact('readwrite',s=>s.delete('last'));
export async function restoreGame(){
 const saved=await transact('readonly',s=>s.get('last'));
 if(!saved)return null;
 if(!Array.isArray(saved.files))throw Error('Biblioteca local inválida.');
 return saved.files.map(([path,blob])=>{
  if(typeof path!=='string'||!(blob instanceof Blob))throw Error('Arquivo local inválido.');
  const file=new File([blob],path.split('/').pop());Object.defineProperty(file,'webkitRelativePath',{value:path});return file;
 });
}
