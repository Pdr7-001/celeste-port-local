import test from 'node:test';
import assert from 'node:assert/strict';
import {indexSerialized,inspectPE,inspectIl2Cpp} from './serialized.mjs';
import {inspectUnity} from './inspect.mjs';
import {selectUnityEntries} from './archive-selection.mjs';
const file=(name,bytes)=>new File([bytes],name);
function fixture(){
 const b=Buffer.alloc(256);let p=48;
 const u8=n=>{b.writeUInt8(n,p++)},i16=n=>{b.writeInt16LE(n,p);p+=2},i32=n=>{b.writeInt32LE(n,p);p+=4},i64=n=>{b.writeBigInt64LE(BigInt(n),p);p+=8},str=s=>{p+=b.write(s,p);u8(0)};
 str('2021.3.35f1');i32(19);u8(0);i32(1);i32(43);u8(0);i16(-1);p+=16;
 i32(1);p=(p+3)&~3;i64(1);i64(0);i32(16);i32(0);
 i32(0);i32(0);i32(0);str('');
 b.writeUInt32BE(22,8);b.writeUInt32BE(p-48,20);b.writeBigUInt64BE(256n,24);b.writeBigUInt64BE(240n,32);return b;
}
test('indexes serialized v22, class and extent',async()=>{const result=await indexSerialized(file('level0',fixture()));assert.equal(result.unityVersion,'2021.3.35f1');assert.equal(result.objects[0].classId,43);assert.equal(result.objects[0].offset,240);assert.equal(result.counts[43],1)});
test('rejects invalid header and truncated file',async()=>{const b=fixture();b.writeBigUInt64BE(900n,24);await assert.rejects(indexSerialized(file('level0',b)),/inconsistente/);await assert.rejects(indexSerialized(file('level0',b.subarray(0,23))),/truncado/)});
test('gathers index and IL2CPP format',async()=>{const m=Buffer.alloc(8);m.writeUInt32LE(0xfab11baf);m.writeUInt32LE(29,4);const report=await inspectUnity([file('level0',fixture()),file('global-metadata.dat',m)]);assert.equal(report.objects,1);assert.equal(report.metadata.version,29)});
test('detects x64 PE and validates signatures',async()=>{const b=Buffer.alloc(128);b.writeUInt16LE(0x5a4d);b.writeUInt32LE(64,60);b.writeUInt32LE(0x4550,64);b.writeUInt16LE(0x8664,68);assert.equal((await inspectPE(file('app.exe',b))).architecture,'x64');await assert.rejects(inspectIl2Cpp(file('bad.dat',Buffer.alloc(8))),/inválidos/)});
test('selects Unity metadata from archive and rejects duplicate',()=>{const e={name:'Game/level0',size:100};assert.deepEqual(selectUnityEntries([e,{name:'Game/other.txt',size:5}]).map(x=>x.path),['Game/level0']);assert.throws(()=>selectUnityEntries([e,e]),/duplicado/)});
