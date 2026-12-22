import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,args:['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-dawn-features=allow_unsafe_apis','--disable-dev-shm-usage']});
const p=await browser.newPage({viewport:{width:1024,height:800}});
p.on('pageerror',e=>console.error(String(e).slice(0,300)));
p.on('requestfailed',r=>console.log('FAIL',r.url().split('?')[0],r.failure().errorText));
let counts={};
p.on('response',r=>{counts[r.status()]=(counts[r.status()]||0)+1;if(r.status()>=400)console.error(r.status(),r.url().split('?')[0]);});
const status=()=>p.locator('#status').textContent();
try{
 await p.addInitScript(()=>Object.defineProperty(navigator,'platform',{value:'Win32'}));
 await p.addInitScript(gib=>{
 if(self===top)return;
 Object.defineProperty(window,'startSession',{set(fn){
 Object.defineProperty(window,'startSession',{value:opts=>{
 const idx=opts.env.findIndex(x=>x.startsWith('GEX_W64_TOP='));
 if(idx<0)throw Error('missing guest cap');
 opts.env[idx]='GEX_W64_TOP=0x'+(gib*2**30).toString(16);
 document.body.dataset.cap=opts.env[idx];
 opts.args.push('-screen-quality','0');
 opts.debug.cpus='1';
 return fn(opts);
 }});
 },configurable:true});
 },Number(process.env.GIB));
 await p.goto('https://pdr7-001.github.io/celeste-port-local/nexus/windows/?probe=1',{waitUntil:'domcontentloaded'});
 await p.waitForSelector('#archive:enabled',{state:'attached',timeout:45000});
 await p.locator('#archive').setInputFiles(process.argv[2]);
 assert.equal(await p.locator('script[type=module]').getAttribute('src'),'app.mjs?v=9');

 await p.locator('#quality:enabled').selectOption('fast',{timeout:90000});
 await p.locator('#start').click({timeout:90000});
 const inner=p.frameLocator('#canvas iframe').locator('canvas');
 await inner.waitFor({state:'attached',timeout:65000});
 const dims=()=>inner.evaluate(c=>[c.width,c.height]);
 console.log('CAP',await p.frameLocator('#canvas iframe').locator('body').getAttribute('data-cap'));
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
 for(let i=1;i<=46;i++){
  await p.waitForTimeout(5000);
  if(i===1)console.log('PROFILE',(await p.locator('#log-output').textContent()).slice(0,70));
  console.log('TIME',i*5,await status(),Math.round((i%8?0:await p.evaluate(()=>Promise.race([performance.measureUserAgentSpecificMemory().then(r=>r.bytes),new Promise(r=>setTimeout(()=>r(0),2000))])).catch(()=>0))/1048576));
  if(await p.locator('#start').isEnabled())break;
  if([24,36,46].includes(i)){
   const pic=await p.screenshot({type:'jpeg',quality:35,timeout:25000}).catch(()=>Buffer.alloc(0));
   console.log('PIC='+pic.toString('base64'));
   if(i>=36&&pic.length&&/Em execução/.test(await status()))break;
  }
 }
 assert.match(await status(),/Em execução/);
 assert.ok(await p.locator('#stage-overlay').isHidden());
}finally{console.log(await status(),(await p.locator('#log-output').textContent()).slice(-1500));await browser.close()}