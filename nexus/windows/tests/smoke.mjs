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
 const code=await page.evaluate(async()=>{
  if(!crossOriginIsolated||!await navigator.gpu?.requestAdapter())throw Error('WebGPU / shared memory unavailable');
  const {start}=await import('/nexus/windows/runtime/site/windemo.mjs');
  const {startGame}=await import('/nexus/windows/adapter.mjs');
  const files={'guest.exe':await (await fetch('/guest.exe')).blob(),'payload.txt':new Blob(['NEXUS-OK'])};
  const handle=await startGame(start,{entry:'guest.exe',files},document.querySelector('#out'),{
    progress:p=>console.log('phase',p.phase),log:s=>console.log(s),crash:c=>console.error('guest crash',JSON.stringify(c))
  });
  try{return await handle.exited}finally{handle.kill()}
 });
 assert.equal(code,37);console.log('Direct PE launch with guest file and working directory passed');
}finally{await browser?.close();server.close();}
