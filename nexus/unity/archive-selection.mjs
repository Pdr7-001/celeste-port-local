import {safePath,MAX_FILES,MAX_ENTRY,MAX_TOTAL} from '../miside/archive-core.mjs';
import {unityPath} from './inspect.mjs';
export function selectUnityEntries(entries){
 if(entries.length>MAX_FILES)throw Error('Arquivo contém mais de 20 mil entradas.');
 const selected=[],seen=new Set();let total=0;
 for(const entry of entries){const path=safePath(entry.name);if(!path||entry.directory||!unityPath(path))continue;
  const key=path.toLowerCase();if(seen.has(key))throw Error('Arquivo duplicado: '+path);seen.add(key);
  if(entry.encrypted)throw Error('Arquivo protegido por senha.');
  if(!Number.isSafeInteger(entry.size)||entry.size<=0||entry.size>MAX_ENTRY||(total+=entry.size)>MAX_TOTAL)throw Error('Limites de extração excedidos.');
  selected.push({...entry,path});
 }
 if(!selected.some(e=>/(^|\/)(?:globalgamemanagers|level\d+|[^/]+\.assets)$/i.test(e.path)))throw Error('Nenhum arquivo serializado Unity encontrado.');
 return selected;
}
