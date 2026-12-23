import test from 'node:test';
import assert from 'node:assert/strict';
import {selectWindowsEntries,prepareWindows,peMachine} from './package.mjs';
import {launchOptions,startGame,measurePresentation,usesCompactProfile,profilesFor,isSoftwareAdapter,resolveResolution,sessionDisk,clearScratch,kernelOOM} from './adapter.mjs';
import {pagedDisk} from './paged-disk.mjs';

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

for(const memoryGiB of [6,6.5,7,8,10,12,15]){
 test('Unity allocator at '+memoryGiB+' GiB',()=>{
  const o=launchOptions({entry:'Foo.exe',files:{}},{},{memoryGiB});
  assert.equal(o.args.includes('-systemallocator'),memoryGiB<=8);
  assert.equal(Number(o.env.find(e=>e.startsWith('GEX_W64_TOP=')).split('=')[1]),memoryGiB*2**30);
 });
}

for(const [quality,memoryGiB,w,h] of [['low',6.5,480,270],['fast',8,640,360],['good',7,854,480],['auto',8,960,540],['sharp',8,960,540],['hd',10,1280,720]]){
 test('fixed desktop and Unity output '+quality+' '+memoryGiB,()=>{
  const {args,size}=launchOptions({entry:'Foo.exe',files:{}},{},{quality,memoryGiB});
  assert.deepEqual(size,{w,h});
  assert.equal(args[args.indexOf('-screen-width')+1],String(w));
  assert.equal(args[args.indexOf('-screen-height')+1],String(h));
  assert.ok(args.includes('-popupwindow'));
 });
}

test('Windows starts with a smaller address range when RAM is unknown',()=>assert.equal(profilesFor(true,false)[0],6.5));
test('Windows with 8 GiB+ RAM starts at 8 GiB with step-down fallback',()=>assert.deepEqual(profilesFor(true,false,8),[8,7,6.5,6]));
test('extended memory requires opt-in on Windows',()=>assert.equal(profilesFor(true,true)[0],15));
test('other platforms keep their existing profile',()=>assert.deepEqual(profilesFor(false,false),[15,12,10,8]));

test('software adapter detection',()=>{
 assert.equal(isSoftwareAdapter({info:{description:'Google SwiftShader'}}),true);
 assert.equal(isSoftwareAdapter({isFallbackAdapter:true}),true);
 assert.equal(isSoftwareAdapter({info:{vendor:'nvidia',description:'NVIDIA GeForce RTX 3060'}}),false);
 assert.equal(resolveResolution({entry:'MiSide.exe'},{quality:'auto',memoryGiB:6.5,softwareGpu:true}).w,480);
 assert.equal(resolveResolution({entry:'MiSide.exe'},{quality:'auto',memoryGiB:8,softwareGpu:false}).w,960);
 assert.equal(resolveResolution({entry:'MiSide.exe'},{quality:'auto',memoryGiB:7,softwareGpu:false}).w,854);
});

test('OPFS unavailable',async()=>assert.equal((await sessionDisk({})).filesystem.kind,'paged'));
test('OPFS denied',async()=>assert.equal((await sessionDisk({getDirectory:async()=>{throw new DOMException('','SecurityError')}})).reason,'SecurityError'));
function fixture(calls,fail=false){
 const writer={write:async bytes=>{calls.push(bytes.length);if(fail)throw new DOMException('','QuotaExceededError')},close:async()=>{},abort:async()=>{}};
 const dir={removeEntry:async f=>calls.push(f),getFileHandle:async()=>({createWritable:async()=>writer})};
 return {estimate:async()=>({quota:1024,usage:0}),getDirectory:async()=>({getDirectoryHandle:async n=>{calls.push(n);return dir}})};
}
test('small estimate with successful write still uses OPFS',async()=>{
 const calls=[];
 const disk=await sessionDisk(fixture(calls));
 assert.deepEqual(calls,['gex-fs-nexus-win-temp-v10','blocks','gex-fs-nexus-win-temp-v10',65536,'probe']);
 const opts=launchOptions({entry:'Foo.exe',files:{}},{},disk);
 assert.deepEqual(opts.filesystem,{kind:'opfs',name:'nexus-win-temp-v10'});
});
test('failed probe cleans up and selects paging',async()=>{
 const calls=[],disk=await sessionDisk(fixture(calls,true));
 assert.equal(disk.reason,'QuotaExceededError');
 assert.equal(calls.at(-1),'probe');
 assert.equal(disk.filesystem.kind,'paged');
});
const createDisk=()=>pagedDisk(class{constructor(sys,opts){assert.equal(opts.cache,64)}},{});
test('sparse disk cross-page write and truncate',async()=>{
 const d=createDisk(),src=Uint8Array.of(1,2,3,4);
 await d.write(65534,src);src.fill(9);
 assert.deepEqual([...await d.read(65533,9)],[0,1,2,3,4]);
 await d.truncate(65535);await d.truncate(65538);
 assert.deepEqual([...await d.read(65534,9)],[1,0,0,0]);
 assert.equal(await d.size(),65538);
});
test('sparse holes and range checks',async()=>{
 const d=createDisk();await d.truncate(2**32);
 assert.deepEqual([...await d.read(2**32-3,7)],[0,0,0]);
 await assert.rejects(d.write(-1,new Uint8Array(3)));
 await assert.rejects(d.truncate(-1));
 await assert.rejects(d.read(Number.MAX_SAFE_INTEGER,5));
});
test('new disk need not exist',async()=>clearScratch({getDirectoryHandle:async()=>{throw new DOMException('','NotFoundError')}}));
test('locked disk is never reused',async()=>assert.rejects(()=>clearScratch({getDirectoryHandle:async()=>{throw new DOMException('','NoModificationAllowedError')}})));
test('fatal kernel exhaustion',()=>assert.equal(kernelOOM('the global kernel could not allocate 16777216 bytes'),true));
test('address reservation warning is not a kernel crash',()=>assert.equal(kernelOOM('1525.6 MiB refused (ENOMEM)'),false));

for(const platform of ['Linux x86_64','Linux aarch64','Win32']){
 test(platform+' uses compact defaults',()=>{
  const compact=usesCompactProfile(platform);
  assert.equal(compact,true);
  assert.deepEqual(profilesFor(compact,false),[6.5,6]);
  assert.deepEqual(profilesFor(compact,false,8),[8,7,6.5,6]);
  assert.equal(profilesFor(compact,true)[0],15);
 });
}
test('Android and macOS are not Linux desktop',()=>{
 assert.equal(usesCompactProfile('Linux armv8l','Android 14'),false);
 assert.equal(usesCompactProfile('MacIntel'),false);
});

test('GL counters exclude desktop redraws and unused swaps',()=>{
 const a=measurePresentation(null,'presented=50 produced=100',1000);
 assert.equal(a.fps,null);
 const b=measurePresentation(a,'presented=65 produced=240',2500);
 assert.equal(b.fps,10);
 assert.equal(measurePresentation(b,'presented=65 produced=400',3500).fps,0);
 assert.equal(measurePresentation(b,'presented=1',3500).fps,null);
 assert.equal(measurePresentation(b,'presented=104',12000).fps,null);
});
test('missing GL samples do not create numbers',()=>{
 for(const gl of [undefined,null,'','produced=1','presented=42x','unpresented=33']){
  assert.equal(measurePresentation(null,gl,2000),null);
 }
});

test('MiSide extended profile retains v15 graphics and CPU settings',()=>{
 const opt=launchOptions({entry:'MiSide.exe',files:{}},{},{memoryGiB:8,quality:'auto',hostCpus:8,softwareGpu:false});
 assert.deepEqual(opt.size,{w:960,h:540});
 assert.equal(opt.debug.cpus,'4');
 assert.equal(opt.debug.inlinedispatch,'1');
 assert.equal(opt.debug.t1fold,'1');
 assert.equal(opt.args.includes('-disable-gpu-skinning'),false);
 assert.equal(opt.args.includes('-force-gfx-direct'),false);
 assert.equal(opt.args.includes('-force-d3d11-singlethreaded'),false);
 assert.equal(opt.args[opt.args.indexOf('-job-worker-count')+1],'2');
 assert.equal(opt.args.includes('-popupwindow'),true);
 assert.equal(opt.args.includes('-screen-quality'),false);
});

for(const entry of ['MiSide.exe','MISIDEDEMO.EXE','MiSide Demo.exe']){
 for(const softwareGpu of [false,true]){
  test(entry+' Unity compatibility on '+(softwareGpu?'software':'hardware'),()=>{
   const game={entry,files:{}};
   const profiles=profilesFor(true,false,8,game);
   assert.deepEqual(profiles,[6.5,6]);
   for(const memoryGiB of profiles){
    const o=launchOptions(game,{},{memoryGiB,hostCpus:12,quality:'auto',softwareGpu});
    assert.deepEqual(o.debug,{cpus:'2',liftmax:'512'});
    assert.equal(o.args[o.args.indexOf('-job-worker-count')+1],'1');
    assert.deepEqual(o.size,{w:480,h:270});
    assert.equal(o.args.includes('-popupwindow'),false);
    for(const flag of ['-force-gfx-direct','-force-d3d11-singlethreaded','-systemallocator','-disable-gpu-skinning','-screen-quality'])assert.ok(o.args.includes(flag));
   }
  });
 }
}
test('MiSide compatibility respects manual resolution and explicit extended memory',()=>{
 const game={entry:'MiSide.exe',files:{}};
 assert.equal(profilesFor(true,true,8,game)[0],15);
 assert.deepEqual(launchOptions(game,{},{memoryGiB:6.5,quality:'hd'}).size,{w:1280,h:720});
});
test('v15 defaults remain intact for other Unity games',()=>{
 const game={entry:'Other.exe',files:{}};
 const [memoryGiB]=profilesFor(true,false,8,game);
 assert.equal(memoryGiB,8);
 const o=launchOptions(game,{},{memoryGiB,hostCpus:8});
 assert.equal(o.debug.cpus,'4');
 assert.equal(o.debug.t1fold,'1');
 assert.deepEqual(o.size,{w:960,h:540});
});
