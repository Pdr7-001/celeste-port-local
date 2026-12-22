import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativeISO} from './native-iso.mjs';
import {writeFile} from 'node:fs/promises';
const f=(path,data)=>{const file=new File([data],path.split('/').pop());Object.defineProperty(file,'webkitRelativePath',{value:path});return file};
const files=[f('Game/MiSide.exe','MZ synthetic'),f('Game/MiSide_Data/StreamingAssets/áudio.bin','test audio'),f('Game/MiSide_Data/empty.txt',''),f('Game/UnityPlayer.dll','DLL synthetic')];
test('creates ISO with primary/Joliet descriptors and valid size',async()=>{
 const blob=createNativeISO(files), bytes=new Uint8Array(await blob.arrayBuffer()),v=new DataView(bytes.buffer);
 assert.equal(blob.size%2048,0);assert.equal(bytes[16*2048],1);assert.equal(bytes[17*2048],2);assert.equal(bytes[18*2048],255);
 assert.equal(new TextDecoder().decode(bytes.slice(17*2048+88,17*2048+91)),'%/E');assert.equal(v.getUint32(16*2048+80,true)*2048,blob.size);
 if(process.env.NEXUS_TEST_ISO)await writeFile(process.env.NEXUS_TEST_ISO,bytes);
});
test('handles many files across directory blocks',async()=>{
 const list=Array.from({length:200},(_,i)=>f('Game/data/file'+i+'.txt','x'));const iso=createNativeISO(list);assert.ok(iso.size>200*2048);
});
test('refuses duplicates, traversal, unsupported names and directory collisions',()=>{
 for(const list of [[f('a.txt','1'),f('A.txt','2')],[f('../a','1')],[f('a:b','x')],[f('folder','x'),f('folder/a','x')],[f('a'.repeat(65),'x')]])assert.throws(()=>createNativeISO(list));
});
test('can package archive intact rather than reinterpret it',async()=>{
 const file=f('MiSide.zip',new Uint8Array([80,75,3,4,1,2,3,4]));const b=createNativeISO([file]);assert.deepEqual(new Uint8Array(await b.slice(-2048,-2040).arrayBuffer()),new Uint8Array([80,75,3,4,1,2,3,4]));
});
