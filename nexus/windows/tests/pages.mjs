import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({headless:true,args:['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-dawn-features=allow_unsafe_apis','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:1024,height:800}});
const p=await context.newPage();
p.on('console',m=>{if(m.type()==='error'||m.text().startsWith('WINE')||m.type()==='warning'&&!m.text().includes('[mesa-gl]'))console.log('WARN',m.text().slice(0,170))});
p.on('pageerror',e=>console.error(String(e).slice(0,300)));
p.on('requestfailed',r=>console.log('FAIL',r.url().split('?')[0],r.failure().errorText));
let counts={};
p.on('response',r=>{counts[r.status()]=(counts[r.status()]||0)+1;if(r.status()>=400)console.error(r.status(),r.url().split('?')[0]);});
const status=()=>p.locator('#status').textContent();
try{
 const denied=false;
 await p.addInitScript(cap=>{
 if(self===top)return;
 Object.defineProperty(window,'startSession',{configurable:true,set(fn){
 Object.defineProperty(window,'startSession',{value:async opts=>{
 const idx=opts.env.findIndex(e=>e.startsWith('GEX_W64_TOP='));
 if(cap!==0){
 opts.debug.cpus='2';
 if(cap===1)opts.args=opts.args.filter(a=>!['-force-gfx-direct','-force-d3d11-singlethreaded','-disable-gpu-skinning'].includes(a));
 if(cap!==3)opts.args=opts.args.filter(a=>a!=='-disable-gpu-skinning');
 if(cap===4)opts.args=opts.args.filter(a=>!['-force-gfx-direct','-force-d3d11-singlethreaded'].includes(a));
 }
  console.log('WINE',opts.env[idx],opts.debug.cpus);
 const h=await fn(opts);
 window.glReport=async()=>{const d=await h.describe({pixels:false});return [d.frames,d.gl,performance.now()];};
 window.playerLog=async()=>{
 const prefix=h.launch.env.find(s=>s.startsWith('WINEPREFIX=')).slice(11);
 return new TextDecoder().decode(await h.filesystem.readFile(prefix+'/drive_c/Nexus/game/nexus-player.log')).slice(-850);
 };
 return h;
 }});
 }});
 },Number(process.env.CAP));
 await p.goto('http://127.0.0.1:8756/nexus/windows/?probe=1',{waitUntil:'domcontentloaded'});
 await p.waitForSelector('#archive:enabled',{state:'attached',timeout:45000});
 for(let i=0;i<15&&(await p.locator('script[type=module]').getAttribute('src'))!=='app.mjs?v=13';i++){
  await p.waitForTimeout(5000);
  await p.goto('http://127.0.0.1:8756/nexus/windows/?v13='+i);
  await p.waitForSelector('#archive:enabled',{state:'attached',timeout:45000});
 }
 const cg=readFileSync('/proc/self/cgroup','utf8').trim().split('::').at(-1);
 const limit=readFileSync('/sys/fs/cgroup'+cg+'/memory.max','utf8').trim();
 console.log('LIMIT',limit);
 assert.equal(Number(limit),8*1024**3);
 console.log('LINUX',await p.evaluate(async()=>[navigator.platform,(await navigator.gpu?.requestAdapter())?.info?.description]));
 assert.match(await p.evaluate(()=>navigator.platform),/^Linux/);
 await p.locator('#archive').setInputFiles(process.argv[2]);
 assert.equal(await p.locator('script[type=module]').getAttribute('src'),'app.mjs?v=13');

 await p.locator('#quality:enabled').waitFor({timeout:90000});
 assert.equal(await p.locator('#quality').inputValue(),'auto');
 const other=await p.context().newPage();
 await other.goto(p.url(),{waitUntil:'domcontentloaded'});
 await other.locator('#archive:enabled').waitFor({state:'attached'});
 if(!await other.locator('#start').isEnabled())await other.locator('#archive').setInputFiles(process.argv[2]);
 await other.locator('#start:enabled').waitFor({timeout:45000});
 await p.bringToFront();
 await p.locator('#start').click({timeout:90000});
 await p.waitForSelector('#canvas iframe');
 await other.locator('#start').click();
 await other.waitForFunction(()=>document.querySelector('#status').textContent.includes('outra aba'),null,{timeout:6000});
 assert.equal(await other.locator('#canvas iframe').count(),0);
 await other.close();
 console.log('LOCK verified');
 const inner=p.frameLocator('#canvas iframe').locator('canvas');
 await inner.waitFor({state:'attached',timeout:65000});
 const dims=()=>inner.evaluate(c=>[c.width,c.height]);
 console.log('SIZE',await dims());
 assert.deepEqual(await dims(),[640,360]);
 await p.setViewportSize({width:1440,height:900});
 await p.locator('#full').click();
 await p.waitForFunction(()=>document.fullscreenElement!==null);
 assert.deepEqual(await dims(),[640,360]);
 await p.waitForFunction(()=>document.querySelector('#canvas iframe').getBoundingClientRect().width>1300,null,{timeout:5000});
 const bounds=await p.locator('#canvas iframe').boundingBox();
 console.log('FULLSCREEN',bounds);
 assert.ok(bounds.width>1300&&bounds.height>700);
 await p.evaluate(()=>document.exitFullscreen());
 await p.setViewportSize({width:1024,height:800});
 for(let i=1;i<=60;i++){
  await p.waitForTimeout(5000);
  if(i===1){
 await p.locator('#log-panel summary').click();
 await p.waitForTimeout(400);
 assert.match(await p.locator('#log-output').textContent(),denied?/Disco paginado.*SecurityError/:/OPFS[\s\S]*Wine: 6\.5 GiB/);
 await p.locator('#log-panel summary').click();
 }
  console.log('TIME',i*5,await status(),counts);
  if(i>6&&p.frames()[1])console.log('GLDATA',await Promise.race([p.frames()[1].evaluate(async()=>JSON.stringify(await window.glReport())).catch(()=>''),p.waitForTimeout(700)]));
  if(i%5===0)try{console.log('GROUP_MIB',Math.round(Number(readFileSync('/sys/fs/cgroup'+cg+'/memory.current','utf8'))/1048576))}catch{}
  if(await p.locator('#start').isEnabled())break;
  if([21,33,38,46,52,60].includes(i)){
   console.log('EVENTS',readFileSync('/sys/fs/cgroup'+cg+'/memory.events','utf8'));
   console.log('PLAYER',await Promise.race([p.frames()[1].evaluate(()=>window.playerLog()).catch(e=>e.message.slice(0,130)),p.waitForTimeout(1500)]));
   const b=await p.locator('#canvas iframe').boundingBox();
   console.log('RECT',b);
   const pic=await p.screenshot({type:'jpeg',quality:35,timeout:25000}).catch(()=>Buffer.alloc(0));
   console.log('PIC='+pic.toString('base64'));
   if(i===46||i===52){await p.keyboard.down('Space');await p.waitForTimeout(1300);await p.keyboard.up('Space');}
   if(i===33||i===38){
    await p.mouse.move(b.x+b.width*.21,b.y+b.height*.39,{steps:8});
    await p.waitForTimeout(600);await p.mouse.down();await p.waitForTimeout(300);await p.mouse.up();
   }
   if(i===21){
    await p.mouse.move(b.x+b.width*.5,b.y+b.height*.968,{steps:10});
    await p.waitForTimeout(600);await p.mouse.down();await p.waitForTimeout(300);await p.mouse.up();
   }
  }
 }
 assert.match(await status(),/Em execução/);
 assert.ok(await p.locator('#stage-overlay').isHidden());
 const diskSize=()=>denied?0:p.evaluate(async()=>{
 try{const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('gex-fs-nexus-win-temp-v10');
 return (await (await dir.getFileHandle('blocks')).getFile()).size;}catch(e){return e.name==='NotFoundError'?0:-1;}
 });
 console.log('DISK',await diskSize());
 if(!denied)assert.notEqual(await diskSize(),0);
 console.log('LOCKS',JSON.stringify(await p.evaluate(async()=>await navigator.locks.query())));
 await p.locator('#stop').click();
 await p.waitForFunction(()=>document.querySelector('#stage').hidden,null,{timeout:12000});
 for(let i=0;i<40&&await diskSize()!==0;i++)await p.waitForTimeout(150);
 console.log('AFTER',await status(),await diskSize());
 await p.waitForFunction(async()=>!(await navigator.locks.query()).held.some(l=>l.name==='nexus-windows-runtime'),null,{timeout:10000});
 assert.equal(await diskSize(),0); console.log('RELEASE verified');
}finally{console.log('END_EVENTS',readFileSync('/sys/fs/cgroup'+readFileSync('/proc/self/cgroup','utf8').trim().split('::').at(-1)+'/memory.events','utf8'));console.log(await status(),(await p.locator('#log-output').textContent()).slice(-1500));await browser.close()}