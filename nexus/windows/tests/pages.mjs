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
   launch=options=>{
    console.log('TRACE active',options.env.join(' '));
    return fn({...options,args:[...options.args,'-systemallocator']});
   };
  }});
 });
 p.on('console',m=>{if(/^(TRACE|MAP)/.test(m.text()))console.log(m.text())});
 await p.goto('https://pdr7-001.github.io/celeste-port-local/nexus/windows/?probe=1',{waitUntil:'domcontentloaded'});
 await p.waitForSelector('#archive:enabled',{state:'attached',timeout:45000});
 await p.locator('#archive').setInputFiles(process.argv[2]);
 assert.equal(await p.locator('script[type=module]').getAttribute('src'),'app.mjs?v=6');

 await p.locator('#start').click({timeout:90000});
 for(let i=1;i<=32;i++){
  await p.waitForTimeout(5000);
  if(i===1)console.log('PROFILE',(await p.locator('#log-output').textContent()).slice(0,70));
  console.log('TIME',i*5,await status(),counts);
  if(await p.locator('#start').isEnabled())break;
  if([24,32].includes(i)){
   const pic=await p.screenshot({type:'jpeg',quality:25,timeout:15000}).catch(()=>Buffer.alloc(0));
   console.log('PIC='+pic.toString('base64'));
  }
 }
 assert.match(await status(),/Em execução/);
 assert.ok(await p.locator('#stage-overlay').isHidden());
}finally{console.log(await status(),(await p.locator('#log-output').textContent()).slice(-1500));await browser.close()}