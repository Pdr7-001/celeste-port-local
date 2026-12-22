import test from 'node:test';
import assert from 'node:assert/strict';
import {selectWindowsEntries,prepareWindows,peMachine} from './package.mjs';
import {launchOptions,startGame,profilesFor} from './adapter.mjs';
const names=['Outer/Foo.exe','Outer/UnityPlayer.dll','Outer/Foo_Data/level0','Outer/GameAssembly.dll','Outer/Data/empty','Outer/UnityCrashHandler64.exe'];
const list=names.map(name=>({name,size:10}));
function pe(machine=0x8664){const buf=new ArrayBuffer(128),d=new DataView(buf);d.setUint16(0,0x5a4d,true);d.setUint32(60,64,true);d.setUint32(64,0x4550,true);d.setUint16(68,machine,true);d.setUint16(84,2,true);d.setUint16(88,machine===0x8664?0x20b:0x10b,true);return new Blob([buf]);}
function file(path,blob){const f=new File([blob],path.split('/').pop());Object.defineProperty(f,'webkitRelativePath',{value:path});return f;}
test('Unity selection retains all sidecar files',()=>assert.equal(selectWindowsEntries(list).length,6));
test('nested root removed',()=>assert.equal(selectWindowsEntries(list)[0].relative,'Foo.exe'));
test('root installation works',()=>assert.equal(selectWindowsEntries(list.map(e=>({...e,name:e.name.slice(6)})))[0].relative,'Foo.exe'));
test('crash handler not chosen',()=>assert.equal(selectWindowsEntries(list).filter(e=>e.executable).length,1));
test('unrelated sibling skipped',()=>assert.equal(selectWindowsEntries([...list,{name:'notes.txt',size:1}]).length,6));
test('missing player rejected',()=>assert.throws(()=>selectWindowsEntries(list.filter(e=>!e.name.includes('UnityPlayer')))));
test('missing data rejected',()=>assert.throws(()=>selectWindowsEntries(list.filter(e=>!e.name.includes('_Data')))));
test('multiple Unity installs rejected',()=>assert.throws(()=>selectWindowsEntries([...list,...list.map(e=>({...e,name:'Second/'+e.name}))])));
for(const name of ['../bad','Outer/AUX.txt','Outer/a.','Outer/a ','Outer/C:bad','Outer/a?b','Outer/a|b','Outer/a<>b','/absolute','Outer/./bad','Outer/../bad','Outer//bad'])test('reject '+name,()=>assert.throws(()=>selectWindowsEntries([...list,{name,size:1}])));
test('case duplicate rejected',()=>assert.throws(()=>selectWindowsEntries([...list,{name:'outer/foo.exe',size:1}])));
test('file directory collision rejected',()=>assert.throws(()=>selectWindowsEntries([...list,{name:'Outer/Foo_Data',size:1}])));
test('encrypted rejected',()=>assert.throws(()=>selectWindowsEntries(list.map(e=>({...e,encrypted:true})))));
test('negative size rejected',()=>assert.throws(()=>selectWindowsEntries(list.map(e=>({...e,size:-1})))));
test('empty allowed',()=>assert.equal(selectWindowsEntries(list.map(e=>({...e,size:0}))).length,6));
test('oversize rejected',()=>assert.throws(()=>selectWindowsEntries(list.map(e=>({...e,size:2**31})))));
test('aggregate limit rejected',()=>assert.throws(()=>selectWindowsEntries(list.map(e=>({...e,size:1024**3})))));
test('PE x64',async()=>assert.equal(await peMachine(pe()),0x8664));
test('PE x86',async()=>assert.equal(await peMachine(pe(0x14c)),0x14c));
test('PE malformed',async()=>assert.rejects(()=>peMachine(new Blob([new Uint8Array(100)]))));
test('PE short',async()=>assert.rejects(()=>peMachine(new Blob([]))));
test('PE bad architecture',async()=>assert.rejects(()=>peMachine(pe(0xaa64))));
test('prepare preserves all paths incl empty',async()=>{const g=await prepareWindows(names.map(n=>file(n,n.endsWith('.dll')||n.endsWith('.exe')?pe():new Blob([]))));assert.equal(g.count,6);assert.equal(g.files['Data/empty'].size,0);});
test('architecture mismatch',async()=>assert.rejects(()=>prepareWindows(names.map(n=>file(n,n.includes('UnityPlayer')?pe(0x14c):pe())))));
test('direct launch, not cmd or explorer',()=>{const o=launchOptions({entry:'Foo.exe',files:{}},{});assert.equal(o.args[0],'C:\\Nexus\\game\\Foo.exe');assert.equal(o.wisp,undefined);assert.equal(o.filesystem,'memory');});
test('call runtime exactly once and return handle',async()=>{let n=0;const result=await startGame(o=>{n++;return o.nexusEntry},{entry:'Foo.exe',files:{}},{});assert.equal(n,1);assert.equal(result,'Foo.exe');});
test('no fake runtime',async()=>assert.rejects(()=>startGame(null,{},{})));

for(const memoryGiB of [7,8,10,12,15]){
 test('Unity allocator at '+memoryGiB+' GiB',()=>{
  const o=launchOptions({entry:'Foo.exe',files:{}},{},{memoryGiB});
  assert.equal(o.args.includes('-systemallocator'),memoryGiB<=8);
  assert.equal(Number(o.env.find(e=>e.startsWith('GEX_W64_TOP=')).split('=')[1]),memoryGiB*2**30);
 });
}

for(const [quality,memoryGiB,w,h] of [['auto',7,640,360],['fast',8,640,360],['auto',8,768,432],['auto',15,960,540],['sharp',8,960,540],['unknown',8,768,432]]){
 test('fixed desktop and Unity output '+quality+' '+memoryGiB,()=>{
  const {args,size}=launchOptions({entry:'Foo.exe',files:{}},{},{quality,memoryGiB});
  assert.deepEqual(size,{w,h});
  assert.equal(args[args.indexOf('-screen-width')+1],String(w));
  assert.equal(args[args.indexOf('-screen-height')+1],String(h));
 });
}

test('Windows starts with a smaller address range',()=>assert.equal(profilesFor(true,false)[0],7));
test('extended memory requires opt-in on Windows',()=>assert.equal(profilesFor(true,true)[0],15));
test('non-Windows profile stays unchanged',()=>assert.deepEqual(profilesFor(false,false),[15,12,10,8]));
