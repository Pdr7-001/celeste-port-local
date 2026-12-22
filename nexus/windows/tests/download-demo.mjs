// Publisher's normal public free demo download flow.
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({acceptDownloads:true});
 await page.goto('https://aihasto.itch.io/miside',{waitUntil:'domcontentloaded'});
 let done=false;
 const download=page.waitForEvent('download',{timeout:90000}).then(d=>{done=true;return d});
 download.catch(()=>{});
 const visibleDownload=()=>page.getByText('Download',{exact:true}).filter({visible:true});
 await visibleDownload().first().click({timeout:15000});
 for(let i=0;i<12&&!done;i++){
  const skip=page.getByText(/No thanks, just take me to the downloads/i).filter({visible:true});
  if(await skip.count()){await skip.first().click();await page.waitForTimeout(1000);continue;}
  const file=page.locator('.upload').filter({hasText:'MiSide.zip'}).getByText('Download',{exact:true}).filter({visible:true});
  if(await file.count()){await file.first().click();break;}
  await page.waitForTimeout(1000);
 }
 const result=await download;
 if(!/\.zip$/i.test(result.suggestedFilename()))throw Error('Unexpected demo download type');
 await result.saveAs(process.argv[2]);
 console.log('Downloaded publisher demo through normal download page');
}finally{await browser.close();}
