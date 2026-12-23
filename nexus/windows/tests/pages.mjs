import jpeg from 'jpeg-js';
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

 await p.goto('http://127.0.0.1:8756/nexus/windows/?v=18',{waitUntil:'domcontentloaded'});
 await p.waitForSelector('#archive:enabled',{state:'attached',timeout:45000});
 for(let i=0;i<15&&(await p.locator('script[type=module]').getAttribute('src'))!=='app.mjs?v=18';i++){
  await p.waitForTimeout(5000);
  await p.goto('http://127.0.0.1:8756/nexus/windows/?v17='+i);
  await p.waitForSelector('#archive:enabled',{state:'attached',timeout:45000});
 }
 const cg=readFileSync('/proc/self/cgroup','utf8').trim().split('::').at(-1);
 const limit=readFileSync('/sys/fs/cgroup'+cg+'/memory.max','utf8').trim();
 console.log('LIMIT',limit);
 assert.equal(Number(limit),8192*1024**2);
 console.log('LINUX',await p.evaluate(async()=>[navigator.platform,(await navigator.gpu?.requestAdapter())?.info?.description]));
 assert.match(await p.evaluate(()=>navigator.platform),/^Linux/);
 await p.locator('#archive').setInputFiles(process.argv[2]);
 assert.equal(await p.locator('script[type=module]').getAttribute('src'),'app.mjs?v=18');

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
 assert.deepEqual(await dims(),[480,270]);
 await p.setViewportSize({width:1440,height:900});
 await p.locator('#full').click();
 await p.waitForFunction(()=>document.fullscreenElement!==null);
 assert.deepEqual(await dims(),[480,270]);
 await p.waitForFunction(()=>document.querySelector('#canvas iframe').getBoundingClientRect().width>1300,null,{timeout:5000});
 const bounds=await p.locator('#canvas iframe').boundingBox();
 console.log('FULLSCREEN',bounds);
 assert.ok(bounds.width>1300&&bounds.height>700);
 await p.evaluate(()=>document.exitFullscreen());
 await p.setViewportSize({width:1024,height:800});
 let lang=0,menu=0;
 for(let i=1;i<=60;i++){
  await p.waitForTimeout(5000);
  if(i===1){
 await p.locator('#log-panel summary').click();
 await p.waitForTimeout(400);
 console.log('MOUNT',(await p.locator('#log-output').textContent()).slice(0,490));
 assert.match(await p.locator('#log-output').textContent(),denied?/Disco paginado.*SecurityError/:/OPFS[\s\S]*Wine: (5|6|6\.5) GiB/);
 await p.locator('#log-panel summary').click();
 }
  console.log('TIME',i*5,await status(),counts);
  if(i%5===0)try{const mem=Object.fromEntries(readFileSync('/sys/fs/cgroup'+cg+'/memory.stat','utf8').trim().split('\n').map(x=>x.split(' ')));console.log('ANON_SHMEM',Math.round((+mem.anon + +mem.shmem)/1048576));console.log('GROUP_MIB',Math.round(Number(readFileSync('/sys/fs/cgroup'+cg+'/memory.current','utf8'))/1048576))}catch{}
  if(await p.locator('#start').isEnabled())break;
  if(i>=6 && (!menu||i<=menu+6||i%6===0)){
   const b=await p.locator('#canvas iframe').boundingBox();
   const pic=await p.screenshot({type:'jpeg',quality:55,timeout:25000});
   const {width,data}=jpeg.decode(pic);
   function rgb(x,y){const j=4*(Math.round(b.x+x*b.width)+width*Math.round(b.y+y*b.height));return [...data.slice(j,j+3)]}
   const purple=([r,g,b])=>r>45&&b>60&&b>g+18&&r>g+15;
   const language=purple(rgb(.34,.32))&&purple(rgb(.44,.85))&&purple(rgb(.38,.95))&&rgb(.36,.09)[0]>145;
   const main=lang&&[.39,.44,.49,.55,.6,.65].filter(y=>purple(rgb(.3,y))).length>=5&&rgb(.8,.4)[0]<65;
   const click=async(x,y)=>{await p.mouse.move(b.x+b.width*x,b.y+b.height*y,{steps:6});await p.waitForTimeout(550);await p.mouse.down();await p.waitForTimeout(510);await p.mouse.up()};
   if(language&&(!lang||i-lang>=3)&&!menu){lang=i; console.log('LANG',i);await click(.5,.953)}
   if(main&&(!menu||i-menu>=3)){menu=i;console.log('NEW_GAME',i);await click(.21,.39)}
   if(i===lang||i===menu||i%12===0||i===menu+6)console.log('PIC='+pic.toString('base64'));
   if(menu&&i>=menu+6&&i%6===0){await p.keyboard.down('Space');await p.waitForTimeout(1200);await p.keyboard.up('Space')}
  }
 }
 assert.ok(lang&&menu,'language and menu screens detected');
 assert.match(await status(),/Em execução/);
 assert.match(await status(),/FPS apresentados/);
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
}finally{console.log('PEAK',Number(readFileSync('/sys/fs/cgroup'+readFileSync('/proc/self/cgroup','utf8').trim().split('::').at(-1)+'/memory.peak','utf8'))/1048576);console.log('END_EVENTS',readFileSync('/sys/fs/cgroup'+readFileSync('/proc/self/cgroup','utf8').trim().split('::').at(-1)+'/memory.events','utf8'));console.log(await status(),(await p.locator('#log-output').textContent()).slice(-1500));await browser.close()}