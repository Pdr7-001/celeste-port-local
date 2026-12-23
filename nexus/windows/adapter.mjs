export function usesCompactProfile(platform,userAgent=''){
 return /^Win/i.test(platform)||(/^Linux/i.test(platform)&&!/Android/i.test(userAgent));
}
export function profilesFor(compact,extended){
 if(!compact)return [15,12,10,8];
 if(extended)return [15,12,10,8,7];
 return [6.5,6];
}
export function launchOptions(game,container,events={}){
 const low=events.quality==='low'||((!events.quality||events.quality==='auto')&&events.memoryGiB<=7&&/^miside(?:demo)?\.exe$/i.test(game.entry));
 const w=low?480:events.quality==='fast'?640:events.quality==='sharp'?960:events.memoryGiB<=7?640:events.memoryGiB<=8?768:960;
 const h=w*9/16;
 return {
  container,size:{w,h},scale:1,filesystem:events.filesystem??'memory',background:'#000000',
  // The package is injected into the guest before startup, never into a network request.
  nexusFiles:game.files,nexusEntry:game.entry,
  args:['C:\\Nexus\\game\\'+game.entry,'-job-worker-count','1','-force-gfx-direct','-force-d3d11-singlethreaded','-force-feature-level-10-1','-disable-gpu-skinning','-screen-fullscreen','0','-screen-width',String(w),'-screen-height',String(h),'-logFile','C:\\Nexus\\game\\nexus-player.log',...(events.memoryGiB<=8?['-systemallocator',...(events.memoryGiB<7?['-screen-quality','0']:[])]:[])],
  env:['WINEGEX_NO_DESKTOP=winewayland.drv','GEX_W64_TOP='+({6:'0x180000000',6.5:'0x1a0000000',7:'0x1c0000000',10:'0x280000000',8:'0x200000000',12:'0x300000000'}[events.memoryGiB]||'0x3c0000000')],debug:{cpus:!low&&events.memoryGiB<7?'1':'2'},restAhead:Boolean(events.restAhead),
  onProgress:events.progress,onCrash:events.crash,onNotice:events.notice,onLog:events.log
 };
}
export async function startGame(start,game,container,events){
 if(typeof start!=='function')throw Error('Runtime não instalado.');
 return start(launchOptions(game,container,events));
}

// Only this disposable Wine disk belongs to the session. The imported files
// remain in IndexedDB. Never reuse a previous session's writable layer.
const scratchName='nexus-win-temp-v10';
export async function clearScratch(root){
 for(let attempt=0;;attempt++)try{
  const dir=await root.getDirectoryHandle('gex-fs-'+scratchName);
  await dir.removeEntry('blocks');return;
 }catch(e){
  if(e.name==='NotFoundError')return;
  if(!['NoModificationAllowedError','InvalidStateError','UnknownError'].includes(e.name)||attempt>=60)throw e;
  await new Promise(resolve=>setTimeout(resolve,50));
 }
}
export function pagedSession(reason){
 return {filesystem:{kind:'paged'},reason};
}
export async function sessionDisk(storage){
 if(!storage?.getDirectory)return pagedSession('OPFS indisponível');
 try{
  const root=await storage.getDirectory();
  await clearScratch(root);
  // The game is already mounted from Blobs. Probe an actual write instead of
  // requiring quota for a second installation plus 512 MiB.
  const dir=await root.getDirectoryHandle('gex-fs-'+scratchName,{create:true});
  const probe=await dir.getFileHandle('probe',{create:true});
  try{
   const writer=await probe.createWritable();
   try{await writer.write(new Uint8Array(65536));await writer.close();}
   catch(e){await writer.abort().catch(()=>{});throw e;}
  }finally{await dir.removeEntry('probe');}
  return {root,filesystem:{kind:'opfs',name:scratchName}};
 }catch(e){return pagedSession(e?.name||'Falha ao abrir OPFS');}
}
export function kernelOOM(reason){
 return /global kernel could not allocate|gex kernel failed: out of memory/i.test(String(reason));
}

// Mesa reports swaps separately from desktop redraws.
export function measurePresentation(previous,gl,now){
 const match=/(?:^|\s)presented=(\d+)(?:\s|$)/.exec(gl??'');
 if(!match)return null;
 const count=Number(match[1]);
 if(!Number.isSafeInteger(count)||!Number.isFinite(now))return null;
 const dt=now-(previous?.time??now);
 if(!previous||dt<=0||dt>4000||count<previous.count)return {time:now,count,fps:null};
 return {time:now,count,fps:Math.round(1000*(count-previous.count)/dt)};
}
