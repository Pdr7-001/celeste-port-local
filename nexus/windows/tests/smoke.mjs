import {chromium} from 'playwright';
import http from 'node:http';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]), exe=resolve(process.argv[3]);
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.wasm':'application/wasm','.css':'text/css'};
const server=http.createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const p=pathname==='/guest.exe'?exe:resolve(root,'.'+pathname);
  const harness=pathname==='/smoke.html';
  res.setHeader('Cross-Origin-Opener-Policy','same-origin');res.setHeader('Cross-Origin-Embedder-Policy','require-corp');
  if(harness){res.setHeader('Content-Type','text/html');res.end('<!doctype html><div id="out" style="width:960px;height:540px"></div>');return}
  if(p!==exe&&!p.startsWith(root+sep))throw Error('path');
  const s=await stat(p);if(!s.isFile())throw Error('not file');
  res.setHeader('Content-Type',mime[extname(p)]||'application/octet-stream');res.setHeader('Accept-Ranges','bytes');
  const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
  if(range){const start=Number(range[1]),end=range[2]?Number(range[2]):s.size-1;if(start>end||end>=s.size){res.writeHead(416).end();return;}res.writeHead(206,{'Content-Range':'bytes '+start+'-'+end+'/'+s.size,'Content-Length':end-start+1});createReadStream(p,{start,end}).pipe(res);}
  else{res.setHeader('Content-Length',s.size);createReadStream(p).pipe(res);}
 }catch{res.writeHead(404).end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-dawn-features=allow_unsafe_apis','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1024,height:768}});
 page.on('console',m=>console.log(m.type(),m.text().slice(0,1000)));
 page.on('pageerror',e=>console.error(e));
 await page.goto('http://127.0.0.1:'+server.address().port+'/smoke.html');
 const demo=process.argv.includes('--demo');
 const capture=demo?(async()=>{await new Promise(r=>setTimeout(r,85000));if(page.isClosed())return;const bytes=await page.screenshot({type:'jpeg',quality:30,clip:{x:0,y:0,width:960,height:540}});console.log('NEXUS_SCREENSHOT_JPEG='+bytes.toString('base64'));})().catch(e=>console.log('Screenshot unavailable:',e.message)):Promise.resolve();
 const code=await page.evaluate(async(demo)=>{
  if(!crossOriginIsolated||!await navigator.gpu?.requestAdapter())throw Error('WebGPU / shared memory unavailable');
  const {start}=await import('/nexus/windows/runtime/site/windemo.mjs');
  const {startGame}=await import('/nexus/windows/adapter.mjs');
  const input=await (await fetch('/guest.exe')).blob();
  let game={entry:'guest.exe',files:{'guest.exe':input,'payload.txt':new Blob(['NEXUS-OK'])}};
  if(demo){const {unpackArchive}=await import('/nexus/miside/archive.mjs');const {prepareWindows}=await import('/nexus/windows/package.mjs');game=await prepareWindows(await unpackArchive(input,{mode:'windows'}));console.log('Demo files',game.count,game.size);}
  const {saveGame,restoreGame,clearGame}=await import('/nexus/windows/local-library.mjs');
  if(!demo){
   await saveGame(game);
   const got=await restoreGame();
   if(got.length!==2||await got.find(f=>f.name==='payload.txt').text()!=='NEXUS-OK')throw Error('Local game library roundtrip failed');
   await clearGame();if(await restoreGame()!==null)throw Error('Local game library clear failed');
   console.log('Local game library storage/restore/removal passed');
  }
  let crash=null;
  const handle=await startGame(start,game,document.querySelector('#out'),{
    progress:p=>console.log('phase',p.phase),log:s=>console.log(s),crash:c=>{crash=c;console.error('guest crash',JSON.stringify(c))}
  });
  try{
   if(!demo)return await handle.exited;
   let active=0,previousFrames=0;
   for(let i=0;i<30;i++){
    const result=await Promise.race([handle.exited.then(code=>({code})),new Promise(r=>setTimeout(()=>r(null),3000))]);
    if(result)return {exited:result.code,crash};
    if(crash)return {crash};
    const d=await handle.describe({pixels:false});console.log('window state',JSON.stringify({frames:d.frames,list:d.list}));if(d.list?.length&&d.frames>previousFrames)active++;previousFrames=d.frames;
   }
   return {active,crash,state:handle.state.phase};
  }finally{if(demo){try{const prefix=handle.launch.env.find(e=>e.startsWith('WINEPREFIX=')).slice(11);const log=await handle.filesystem.readFile(prefix+'/drive_c/Nexus/game/nexus-player.log',{encoding:'utf-8'});console.log('Unity player log:',String(log).slice(-16000));}catch(e){console.log('Unity player log unavailable:',e.message)}}handle.kill()}
 },demo);
 if(demo){await capture;console.log('Demo result',JSON.stringify(code));assert.equal(code.crash,null);assert.ok(code.active>=10,'Demo did not present changing window frames');}else{assert.equal(code,37);console.log('Direct PE launch with guest file and working directory passed');}
}finally{await browser?.close();server.close();}
