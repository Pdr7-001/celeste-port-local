// Uses the publisher's normal public free demo download flow.
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({acceptDownloads:true});
 await page.goto('https://aihasto.itch.io/miside',{waitUntil:'domcontentloaded'});
 let download=page.waitForEvent('download',{timeout:90000});
 download.catch(()=>{});
 const button=page.getByText('Download',{exact:true}).first();
 await button.click();
 const skip=page.getByText(/No thanks, just take me to the downloads/i);
 if(await skip.isVisible({timeout:3000}).catch(()=>false))await skip.click();
 await Promise.race([download.then(()=>true),page.getByText('MiSide.zip',{exact:true}).waitFor({state:'visible',timeout:15000}).then(()=>false)]).then(async ready=>{
  if(!ready){const link=page.locator('.upload').filter({hasText:'MiSide.zip'}).getByText('Download',{exact:true}).first();if(await link.count())await link.click();}
 });
 const result=await download;
 if(!/\.zip$/i.test(result.suggestedFilename()))throw Error('Unexpected demo download type');
 await result.saveAs(process.argv[2]);
 console.log('Downloaded publisher demo through normal download page');
}finally{await browser.close();}
