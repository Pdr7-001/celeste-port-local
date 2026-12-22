import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {inspectBuild,unpackResource} from './build.mjs';
const file=(name,body)=>new File([body],name);
const wasm=Uint8Array.of(0,97,115,109,1,0,0,0);
const build=()=>[file('game.loader.js','function createUnityInstance(){}'),file('game.framework.js','js'),file('game.data','data'),file('game.wasm',wasm)];
test('recognizes modern uncompressed build',async()=>{const found=await inspectBuild(build());assert.equal(found.name,'game');assert.equal(found.files.code.name,'game.wasm')});
test('rejects Windows installation',async()=>{await assert.rejects(inspectBuild([file('MiSide.exe','MZ')]),/Windows/)});
test('rejects missing file',async()=>{await assert.rejects(inspectBuild(build().slice(0,3)),/ausente/)});
test('rejects invalid wasm',async()=>{const files=build();files[3]=file('game.wasm','MZ');await assert.rejects(inspectBuild(files),/WebAssembly/)});
test('rejects invalid compressed bytes',async()=>{const files=build();files[3]=file('game.wasm.br','abc');await assert.rejects(inspectBuild(files))});
test('rejects more than one candidate',async()=>{await assert.rejects(inspectBuild([...build(),file('other.loader.js','x')]),/somente uma/)});

for(const [suffix,compress] of [['gz',gzipSync],['br',brotliCompressSync]]){
 test('normalizes '+suffix+' build and instantiates its wasm',async()=>{
  const files=build();for(let i=1;i<files.length;i++)files[i]=file(files[i].name+'.'+suffix,compress(Buffer.from(await files[i].arrayBuffer())));
  const found=await inspectBuild(files);
  assert.equal(found.files.code.name,'game.wasm');
  assert.equal(await found.files.framework.text(),'js');assert.equal(await found.files.data.text(),'data');
  assert.ok((await WebAssembly.instantiate(await found.files.code.arrayBuffer())).instance);
 });
}
test('rejects ambiguous compressed and raw variants',async()=>{await assert.rejects(inspectBuild([...build(),file('game.wasm.gz',gzipSync(wasm))]),/duplicadas/)});
test('rejects decompression beyond limit',async()=>{await assert.rejects(unpackResource(file('data.gz',gzipSync(Buffer.alloc(256))),'gzip',{limit:128}),/limites/)});
test('honors cancellation before processing',async()=>{const c=new AbortController();c.abort();await assert.rejects(inspectBuild(build(),{signal:c.signal}),/abort/i)});
test('rejects unsupported fallback',async()=>{const f=build();f[3]=file('game.wasm.unityweb','abc');await assert.rejects(inspectBuild(f),/unityweb/)});
