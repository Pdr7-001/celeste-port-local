import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateRawSync,gzipSync,brotliCompressSync} from 'node:zlib';
import {Worker as NodeWorker} from 'node:worker_threads';
import {crc32,selectEntries} from './archive-core.mjs';
import {unpackArchive} from './archive.mjs';
import {inspectBuild} from './build.mjs';
globalThis.Worker=class{
 constructor(url){this.worker=new NodeWorker(new URL('../../tests/worker-shim.mjs',import.meta.url),{workerData:url.href});this.worker.on('message',data=>this.onmessage?.({data}));this.worker.on('error',e=>this.onerror?.(e));}
 postMessage(value){this.worker.postMessage(value)}
 terminate(){return this.worker.terminate()}
};
const build=()=>[
 ['Folder/Build/game.loader.js',Buffer.from('function createUnityInstance(){}')],
 ['Folder/Build/game.framework.js',Buffer.from('js')],
 ['Folder/Build/game.data',Buffer.from('data')],
 ['Folder/Build/game.wasm',Buffer.from([0,97,115,109,1,0,0,0])],
 ['Folder/ignored.txt',Buffer.from('ignored')]
];
function zip(files,method=8){
 const local=[],central=[];let offset=0;
 for(const [name,body] of files){
  const n=Buffer.from(name), payload=method===8?deflateRawSync(body):body, crc=crc32(body);
  const a=Buffer.alloc(30);a.writeUInt32LE(0x04034b50);a.writeUInt16LE(20,4);a.writeUInt16LE(method,8);a.writeUInt32LE(crc,14);a.writeUInt32LE(payload.length,18);a.writeUInt32LE(body.length,22);a.writeUInt16LE(n.length,26);
  const b=Buffer.alloc(46);b.writeUInt32LE(0x02014b50);b.writeUInt16LE(20,4);b.writeUInt16LE(20,6);b.writeUInt16LE(method,10);b.writeUInt32LE(crc,16);b.writeUInt32LE(payload.length,20);b.writeUInt32LE(body.length,24);b.writeUInt16LE(n.length,28);b.writeUInt32LE(offset,42);
  local.push(a,n,payload);central.push(b,n);offset+=a.length+n.length+payload.length;
 }
 const dir=Buffer.concat(central), e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50);e.writeUInt16LE(files.length,8);e.writeUInt16LE(files.length,10);e.writeUInt32LE(dir.length,12);e.writeUInt32LE(offset,16);
 return Buffer.concat([...local,dir,e]);
}
function rar4(files){
 const block=(type,flags,rest)=>{const h=Buffer.alloc(7+rest.length);h[2]=type;h.writeUInt16LE(flags,3);h.writeUInt16LE(h.length,5);rest.copy(h,7);h.writeUInt16LE(crc32(h.subarray(2))&65535);return h};
 const out=[Buffer.from([82,97,114,33,26,7,0]),block(0x73,0,Buffer.alloc(6))];
 for(const [name,body] of files){
  const n=Buffer.from(name), r=Buffer.alloc(25+n.length);r.writeUInt32LE(body.length,0);r.writeUInt32LE(body.length,4);r[8]=2;r.writeUInt32LE(crc32(body),9);r[17]=20;r[18]=0x30;r.writeUInt16LE(n.length,19);r.writeUInt32LE(0x20,21);n.copy(r,25);out.push(block(0x74,0x8000,r),body);
 }
 out.push(block(0x7b,0,Buffer.alloc(0)));return Buffer.concat(out);
}
function rar5(files){
 const vi=n=>{const a=[];do{let b=n%128;n=Math.floor(n/128);if(n)b|=128;a.push(b)}while(n);return Buffer.from(a)};
 const block=(...fields)=>{const header=Buffer.concat(fields.map(x=>typeof x==='number'?vi(x):x)), bytes=Buffer.concat([vi(header.length),header]), crc=Buffer.alloc(4);crc.writeUInt32LE(crc32(bytes));return Buffer.concat([crc,bytes])};
 const out=[Buffer.from([82,97,114,33,26,7,1,0]),block(1,0,0)];
 for(const [name,body] of files){const n=Buffer.from(name),crc=Buffer.alloc(4);crc.writeUInt32LE(crc32(body));out.push(block(2,2,body.length,4,body.length,0x20,crc,0,0,n.length,n),body)}
 out.push(block(5,0,0));return Buffer.concat(out);
}
for(const [kind,make] of [['ZIP store',f=>zip(f,0)],['ZIP deflate',f=>zip(f)],['RAR4',rar4],['RAR5',rar5]]){
 test(kind+' extracts four files, preserves paths, validates Unity',async()=>{
  const files=await unpackArchive(new Blob([make(build())]));assert.equal(files.length,4);assert.equal(files[0].webkitRelativePath,'Folder/Build/game.loader.js');assert.equal((await inspectBuild(files)).name,'game');
 });
 test(kind+' diagnoses native Windows archives',async()=>{await assert.rejects(unpackArchive(new Blob([make([['MiSide.exe',Buffer.from('MZ')]])])),/Windows/);});
}
test('ZIP rejects corrupted payload',async()=>{const b=zip(build(),0);b[30+Buffer.byteLength(build()[0][0])]^=1;await assert.rejects(unpackArchive(new Blob([b])),/integridade/);});
test('rejects traversal, duplicates and oversized entries',()=>{
 const entries=build().map(([name,b])=>({name,size:b.length}));
 assert.throws(()=>selectEntries([...entries,entries[0]]),/duplicados/);
 assert.throws(()=>selectEntries(entries.map(x=>({...x,name:'../'+x.name}))),/sem .loader/);
 assert.throws(()=>selectEntries(entries.map((x,i)=>({...x,size:i===2?2*1024**3:x.size}))),/limites/);
});
test('rejects already-cancelled import',async()=>{const controller=new AbortController();controller.abort();await assert.rejects(unpackArchive(new Blob([zip(build())]),{signal:controller.signal}),/abort/i);});
for(const [kind,make] of [['ZIP store',f=>zip(f,0)],['ZIP deflate',f=>zip(f)],['RAR4',rar4],['RAR5',rar5]]){
 for(const [suffix,compress] of [['gz',gzipSync],['br',brotliCompressSync]]){
  test(kind+' preserves nested '+suffix+' build until normalization',async()=>{
   const entries=build().map(([name,body])=>/\.(data|wasm|framework\.js)$/.test(name)?[name+'.'+suffix,compress(body)]:[name,body]);
   const files=await unpackArchive(new Blob([make(entries)]));
   assert.equal(files.length,4);assert.ok(files.some(f=>f.name==='game.wasm.'+suffix));
   const found=await inspectBuild(files);assert.equal(await found.files.data.text(),'data');
   assert.ok((await WebAssembly.instantiate(await found.files.code.arrayBuffer())).instance);
  });
 }
}

for(const [kind,make] of [['ZIP store',f=>zip(f,0)],['ZIP deflate',f=>zip(f)],['RAR4',rar4],['RAR5',rar5]]){
 test(kind+' extracts complete Windows tree',async()=>{
  const b=Buffer.alloc(128);b.writeUInt16LE(0x5a4d);b.writeUInt32LE(64,60);b.writeUInt32LE(0x4550,64);b.writeUInt16LE(0x8664,68);b.writeUInt16LE(2,84);b.writeUInt16LE(0x20b,88);
  const entries=[['Game/Game.exe',b],['Game/UnityPlayer.dll',b],['Game/Game_Data/level0',Buffer.from('data')],['Game/Data/empty.txt',Buffer.alloc(0)],['Game/GameAssembly.dll',b]];
  const files=await unpackArchive(new Blob([make(entries)]),{mode:'windows'});assert.equal(files.length,5);
  const {prepareWindows}=await import('../windows/package.mjs');const g=await prepareWindows(files);assert.equal(g.entry,'Game.exe');assert.equal(g.files['Data/empty.txt'].size,0);
 });
}
