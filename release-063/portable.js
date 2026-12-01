import {SAVE_KEY, readSlots} from './campaign.js';
const DB='celeste-port-local.assets.v1', STORE='assets';
export function assetPath(f){return String(f.webkitRelativePath||'').replace(/\\/g,'/');}
export function gameAssets(files){
 const byPath=new Map();
 for(const f of files){const p=assetPath(f);if(!p||p.split('/').some(x=>!x||x==='.'||x==='..'))continue;
  if(/(?:^|\/)Content\/(?:Maps\/.*\.bin|Graphics\/.*\.(?:meta|data|xml)|Dialog\/.*\.txt)$/i.test(p))byPath.set(p.toLowerCase(),f);
 }
 return [...byPath.values()];
}
export function validateAssets(files){if(!files.some(f=>/(?:^|\/)Content\/Maps\/.*\.bin$/i.test(assetPath(f))))throw Error('Escolha a pasta original que contém Content/Maps.');return files;}
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'path'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Feche as outras abas do jogo.'));});}
async function transact(mode,run){const d=await openDB();try{return await new Promise((resolve,reject)=>{const t=d.transaction(STORE,mode);let result; t.oncomplete=()=>resolve(result?.result);t.onabort=()=>reject(t.error||Error('Armazenamento interrompido'));t.onerror=()=>reject(t.error);try{result=run(t.objectStore(STORE));}catch(e){t.abort();reject(e);}});}finally{d.close();}}
export async function storeAssets(files){const selected=validateAssets(gameAssets(files));await transact('readwrite',s=>{s.clear();for(const f of selected)s.put({path:assetPath(f),name:f.name,blob:f,lastModified:f.lastModified||0});});return selected.length;}
export async function restoreAssets(){const rows=await transact('readonly',s=>s.getAll());return rows.filter(r=>r.blob instanceof Blob).map(r=>({webkitRelativePath:r.path,name:r.name,size:r.blob.size,lastModified:r.lastModified,arrayBuffer:()=>r.blob.arrayBuffer(),text:()=>r.blob.text()}));}
export function clearAssets(){return transact('readwrite',s=>s.clear());}
export function exportSaves(storage){return JSON.stringify({format:'celeste-port-local-save',version:1,slots:readSlots(storage)},null,2);}
export function parseSaves(text){const data=JSON.parse(text);if(data?.format!=='celeste-port-local-save'||data.version!==1||!Array.isArray(data.slots)||data.slots.length!==3)throw Error('Arquivo de save incompatível.');for(const s of data.slots){if(s!==null&&(typeof s!=='object'||typeof s.name!=='string'||!Number.isInteger(s.unlocked)))throw Error('Save inválido.');}const slots=readSlots({getItem:()=>JSON.stringify(data.slots)});return JSON.stringify(slots);}
export function importSaves(storage,text){const cleaned=parseSaves(text);storage.setItem(SAVE_KEY,cleaned);}
