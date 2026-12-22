export function launchOptions(game,container,events={}){
 return {
  container,size:'fit',scale:1,filesystem:'memory',background:'#000000',
  // The package is injected into the guest before startup, never into a network request.
  nexusFiles:game.files,nexusEntry:game.entry,
  args:['C:\\Nexus\\game\\'+game.entry,'-job-worker-count','1','-force-gfx-direct','-force-d3d11-singlethreaded','-force-feature-level-10-1','-disable-gpu-skinning','-screen-fullscreen','0','-screen-width',events.memoryGiB<=8?'768':'960','-screen-height',events.memoryGiB<=8?'432':'540','-logFile','C:\\Nexus\\game\\nexus-player.log',...(events.memoryGiB<=8?['-systemallocator']:[])],
  env:['WINEGEX_NO_DESKTOP=winewayland.drv','GEX_W64_TOP='+({7:'0x1c0000000',10:'0x280000000',8:'0x200000000',12:'0x300000000'}[events.memoryGiB]||'0x3c0000000')],debug:{cpus:'2'},restAhead:Boolean(events.restAhead),
  onProgress:events.progress,onCrash:events.crash,onNotice:events.notice,onLog:events.log
 };
}
export async function startGame(start,game,container,events){
 if(typeof start!=='function')throw Error('Runtime não instalado.');
 return start(launchOptions(game,container,events));
}
