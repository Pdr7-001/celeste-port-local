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
 await p.addInitScript(()=>{
  let launch;
  Object.defineProperty(window,'startSession',{configurable:true,get:()=>launch,set:fn=>{
   launch=async options=>{
    console.log('TRACE active',options.env.join(' '));
    const h=await fn({...options,env:[...options.env,'WINEDEBUG=-all,+virtual'],onLog:s=>{
     for(const l of s.split('\n')){
      if(!l.includes('trace:virtual:')){options.onLog(l);continue;}
      if(l.includes('map_view')||l.includes('allocate_virtual_memory')||l.includes('got mem'))console.log('MAP',l.slice(0,160));
     }
    }});
    window.guest=h;return h;
   };
  }});
 });
 p.on('console',m=>{if(/^(TRACE|MAP)/.test(m.text()))console.log(m.text())});
 await p.goto('https://pdr7-001.github.io/celeste-port-local/nexus/windows/?probe=1',{waitUntil:'domcontentloaded'});
 await p.waitForSelector('#archive:enabled',{state:'attached',timeout:45000});
 await p.locator('#archive').setInputFiles(process.argv[2]);
 assert.equal(await p.locator('script[type=module]').getAttribute('src'),'app.mjs?v=6');

 await p.locator('#start').click({timeout:90000});
 for(let i=1;i<=18;i++){
  await p.waitForTimeout(5000);
  if(i===1)console.log('PROFILE',(await p.locator('#log-output').textContent()).slice(0,70));
  console.log('TIME',i*5,await status(),counts);
  if((await status()).includes('reservar memória')||await p.locator('#start').isEnabled())break;
  if([24,34].includes(i)){
   const pic=await p.screenshot({type:'jpeg',quality:25,timeout:15000}).catch(()=>Buffer.alloc(0));
   console.log('PIC='+pic.toString('base64'));
  }
 }
 console.log('PLAYER',await p.frames()[1].evaluate(async()=>{const h=window.guest; const prefix=h.launch.env.find(e=>e.startsWith('WINEPREFIX=')).slice(11);return (await h.filesystem.readFile(prefix+'/drive_c/Nexus/game/nexus-player.log',{encoding:'utf-8'})).slice(-2000)}));
 assert.match(await status(),/Em execução/);
 assert.ok(await p.locator('#stage-overlay').isHidden());
}finally{console.log(await status(),(await p.locator('#log-output').textContent()).slice(-1500));await browser.close()}