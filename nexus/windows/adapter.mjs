export const QUALITY_MODES=Object.freeze(['auto','low','fast','good','sharp','hd']);

export function usesCompactProfile(platform,userAgent=''){
 return /^Win/i.test(platform)||(/^Linux/i.test(platform)&&!/Android/i.test(userAgent));
}

export function isMiSide(game){
 return /^miside(?:[ _-]?demo)?\.exe$/i.test(String(game?.entry||''));
}

export function profilesFor(compact,extended,deviceMemoryGiB=0,game){
 // Device Memory reports a bucket, not the Windows commit budget available to Wine.
 if(isMiSide(game)&&!extended)return [6.5,6];
 if(!compact)return [15,12,10,8];
 if(extended)return [15,12,10,8,7];
 if(Number(deviceMemoryGiB)>=8)return [8,7,6.5,6];
 return [6.5,6];
}

export function isSoftwareAdapter(adapter){
 if(!adapter)return false;
 if(adapter.isFallbackAdapter||adapter.info?.isFallbackAdapter)return true;
 const desc=[adapter.info?.vendor,adapter.info?.architecture,adapter.info?.device,adapter.info?.description].filter(Boolean).join(' ');
 return /swiftshader|llvmpipe|lavapipe|software|basic render|warp/i.test(desc);
}

export function resolveResolution(game,events={}){
 const q=events.quality||'auto';
 if(q==='low')return {w:480,h:270,lowQuality:true};
 if(q==='fast')return {w:640,h:360,lowQuality:false};
 if(q==='good')return {w:854,h:480,lowQuality:false};
 if(q==='sharp')return {w:960,h:540,lowQuality:false};
 if(q==='hd')return {w:1280,h:720,lowQuality:false};
 const mem=Number(events.memoryGiB)||15;
 const isMiside=isMiSide(game);
 if(isMiside&&mem<=6.5)return {w:480,h:270,lowQuality:true};
 if(events.softwareGpu){
  const w=mem<=7&&isMiside?480:640;
  return {w,h:Math.round(w*9/16),lowQuality:w<=480};
 }
 const w=mem<=6.5?640:mem<=7?(isMiside?854:640):960;
 return {w,h:Math.round(w*9/16),lowQuality:false};
}

export function launchOptions(game,container,events={}){
 const mem=Number(events.memoryGiB)||15;
 const {w,h,lowQuality}=resolveResolution(game,events);
 const compatible=isMiSide(game)&&mem<=6.5;
 const hostCpus=Number(events.hostCpus)||0;
 const constrained=Boolean(events.softwareGpu)||mem<7;
 const cpuCount=constrained?2:Math.min(4,Math.max(2,hostCpus||(mem>=8?4:2)));
 const threadedGfx=!events.softwareGpu&&mem>=7;
 const jobWorkers=cpuCount>=4?'2':'1';
 const reduceTexQuality=lowQuality||(Boolean(events.softwareGpu)&&mem<7);
 const args=[
  'C:\\Nexus\\game\\'+game.entry,
  '-job-worker-count',jobWorkers,
  ...(threadedGfx?[]:['-force-gfx-direct','-force-d3d11-singlethreaded']),
  '-force-feature-level-10-1',
  ...(compatible?['-disable-gpu-skinning']:['-popupwindow']),
  '-screen-fullscreen','0',
  '-screen-width',String(w),
  '-screen-height',String(h),
  '-logFile','C:\\Nexus\\game\\nexus-player.log',
  ...(mem<=8?['-systemallocator',...(reduceTexQuality?['-screen-quality','0']:[])]:[])
 ];
 const w64Top={6:'0x180000000',6.5:'0x1a0000000',7:'0x1c0000000',8:'0x200000000',10:'0x280000000',12:'0x300000000'}[mem]||'0x3c0000000';
 return {
  container,size:{w,h},scale:1,filesystem:events.filesystem??'memory',background:'#000000',
  // The package is injected into the guest before startup, never into a network request.
  nexusFiles:game.files,nexusEntry:game.entry,
  args,
  env:['WINEGEX_NO_DESKTOP=winewayland.drv','GEX_W64_TOP='+w64Top],
  debug:compatible?{cpus:'2',liftmax:'512'}:{cpus:String(cpuCount),inlinedispatch:'1',t1fold:'1'},
  restAhead:Boolean(events.restAhead),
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
