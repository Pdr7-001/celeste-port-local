// Read only the two known resource stores, without opening or creating absent databases.
const stores=Object.freeze({celeste:{name:'celeste-port-local.assets.v1',store:'assets'},stardew:{name:'vale-web-resource-cache-v1',store:'resources'}});
export async function cacheStatus(id,api=globalThis.indexedDB){
 const spec=stores[id];if(!spec||!api||typeof api.databases!=='function')return {state:'unknown'};
 try{
  const databases=await api.databases();if(!databases.some(d=>d.name===spec.name))return {state:'missing',count:0};
  return await new Promise(resolve=>{let finished=false;const done=value=>{if(!finished){finished=true;clearTimeout(timer);resolve(value)}};const timer=setTimeout(()=>done({state:'unknown'}),2500);
   const r=api.open(spec.name);r.onupgradeneeded=()=>{r.transaction.abort();done({state:'missing',count:0})};r.onerror=r.onblocked=()=>done({state:'unknown'});
   r.onsuccess=()=>{const db=r.result;if(finished){db.close();return}try{const tx=db.transaction(spec.store,'readonly'),q=tx.objectStore(spec.store).count();q.onsuccess=()=>done({state:q.result?'ready':'missing',count:q.result});q.onerror=()=>done({state:'unknown'});tx.oncomplete=tx.onabort=()=>db.close();}catch{db.close();done({state:'unknown'})}};
  });
 }catch{return {state:'unknown'}}
}
