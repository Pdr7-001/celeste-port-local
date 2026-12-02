import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker as NodeWorker} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
import {unpackArchive} from '../release-064/archive.js';
import {rarResourcePath,selectRar} from '../rar.js';

globalThis.Worker=class{
 constructor(url){
  this.worker=new NodeWorker(new URL('./worker-shim.mjs',import.meta.url),{workerData:url.href});
  this.worker.on('message',data=>this.onmessage?.({data}));
  this.worker.on('error',e=>this.onerror?.(e));
  this.worker.on('messageerror',e=>this.onmessageerror?.(e));
 }
 postMessage(value){this.worker.postMessage(value)}
 terminate(){return this.worker.terminate()}
};
// Small original synthetic fixtures in RAR4, RAR5 and classic deflate ZIP.
const fixtures={
 4:'UmFyIRoHAM+QcwAADQAAAAAAAACleHQAgD8AFQAAABUAAAACtlgdzwAAAAAUMB8AIAAAAFNhbXBsZS9Db250ZW50L01hcHMvRXhhbXBsZS5iaW5zeW50aGV0aWMgZ2VuZXJpYyBtYXBzO3QAgD4ABwAAAAcAAAACn5vsbgAAAAAUMB4AIAAAAFNhbXBsZS9Db250ZW50L0RpYWxvZy9UZXN0LnR4dGV4YW1wbGX4NXQAgEEACAAAAAgAAAACOGigUAAAAAAUMCEAIAAAAFNhbXBsZS9Db250ZW50L0dyYXBoaWNzL0F0bGFzLnhtbDxhdGxhcy8+Wml0AIAyAA0AAAANAAAAAv8e7h0AAAAAFDASACAAAABTYW1wbGUvaWdub3JlZC5leGVub3QgYSBwcm9ncmFtBLB7AAAHAA==',
 5:'UmFyIRoHAQDFGjMyAwEAAEaVzS0sAgIVBBUgtlgdzwAAH1NhbXBsZS9Db250ZW50L01hcHMvRXhhbXBsZS5iaW5zeW50aGV0aWMgZ2VuZXJpYyBtYXDTW5IwKwICBwQHIJ+b7G4AAB5TYW1wbGUvQ29udGVudC9EaWFsb2cvVGVzdC50eHRleGFtcGxl5waEBi4CAggECCA4aKBQAAAhU2FtcGxlL0NvbnRlbnQvR3JhcGhpY3MvQXRsYXMueG1sPGF0bGFzLz4Ito9FHwICDQQNIP8e7h0AABJTYW1wbGUvaWdub3JlZC5leGVub3QgYSBwcm9ncmFtGbI6NQMFAAA=',
 zip:'UEsDBBQAAAAIADdUgl22WB3PFQAAABUAAAAfAAAAU2FtcGxlL0NvbnRlbnQvTWFwcy9FeGFtcGxlLmJpbiuuzCvJSC3JTFZIT81LLQLSuYkFAFBLAwQUAAAACAA3VIJdn5vsbgkAAAAHAAAAHgAAAFNhbXBsZS9Db250ZW50L0RpYWxvZy9UZXN0LnR4dEutSMwtyEkFAFBLAwQUAAAACAA3VIJdOGigUAoAAAAIAAAAIQAAAFNhbXBsZS9Db250ZW50L0dyYXBoaWNzL0F0bGFzLnhtbLNJLMlJLNa3AwBQSwMEFAAAAAgAN1SCXf8e7h0PAAAADQAAABIAAABTYW1wbGUvaWdub3JlZC5leGXLyy9RSFQoKMpPL0rMBQBQSwECFAMUAAAACAA3VIJdtlgdzxUAAAAVAAAAHwAAAAAAAAAAAAAAgAEAAAAAU2FtcGxlL0NvbnRlbnQvTWFwcy9FeGFtcGxlLmJpblBLAQIUAxQAAAAIADdUgl2fm+xuCQAAAAcAAAAeAAAAAAAAAAAAAACAAVIAAABTYW1wbGUvQ29udGVudC9EaWFsb2cvVGVzdC50eHRQSwECFAMUAAAACAA3VIJdOGigUAoAAAAIAAAAIQAAAAAAAAAAAAAAgAGXAAAAU2FtcGxlL0NvbnRlbnQvR3JhcGhpY3MvQXRsYXMueG1sUEsBAhQDFAAAAAgAN1SCXf8e7h0PAAAADQAAABIAAAAAAAAAAAAAAIAB4AAAAFNhbXBsZS9pZ25vcmVkLmV4ZVBLBQYAAAAABAAEACgBAAAfAQAAAAA=',
};
for(const [name,data] of Object.entries(fixtures)){
 test('imports archive '+name+' through release importer, preserves paths and filters exe',async()=>{
  const files=await unpackArchive(new Blob([Buffer.from(data,'base64')]));
  assert.deepEqual(files.map(f=>f.webkitRelativePath),['Sample/Content/Maps/Example.bin','Sample/Content/Dialog/Test.txt','Sample/Content/Graphics/Atlas.xml']);
  assert.deepEqual(await Promise.all(files.map(f=>f.text())),['synthetic generic map','example','<atlas/>']);
 });
}
test('rejects unknown signatures, path traversal, password, multipart, duplicates and excessive sizes',async()=>{
 assert.equal(rarResourcePath('../Content/Maps/a.bin'),null);
 assert.equal(rarResourcePath('C:/Content/Maps/a.bin'),null);
 assert.equal(rarResourcePath('install\\Content\\Maps\\a.bin'),'install/Content/Maps/a.bin');
 const h={name:'Content/Maps/a.bin',unpSize:5,flags:{}};
 const list=(fileHeaders,flags={})=>({arcHeader:{flags},fileHeaders});
 assert.throws(()=>selectRar(list([])),/Content\/Maps/);
 assert.throws(()=>selectRar(list([h],{volume:true})),/partes/);
 assert.throws(()=>selectRar(list([h],{headerEncrypted:true})),/senha/);
 assert.throws(()=>selectRar(list([{...h,flags:{encrypted:true}}])),/senha/);
 assert.throws(()=>selectRar(list([h,{...h,name:'CONTENT/MAPS/A.BIN'}])),/duplicados/);
 assert.throws(()=>selectRar(list([{...h,unpSize:100*1024*1024}])),/limites/);
 await assert.rejects(()=>unpackArchive(new Blob(['not an archive'])),/Formato/);
});
test('offline cache has all files including local reader WASM',async()=>{
 const sw=await readFile(new URL('../sw.js',import.meta.url),'utf8');
 const files=JSON.parse(sw.match(/const FILES=(\[.*?\]);/)[1]);
 assert.ok(files.includes('vendor/rar/unrar.wasm'));
 for(const file of files)await readFile(new URL('../'+file,import.meta.url));
});
