// Unity serialized-file index reader. Version 22, not an implementation of Unity gameplay.
const MAX_META=64*1024*1024, MAX_TYPES=100000, MAX_OBJECTS=1000000;
function requireInt(v,label){if(!Number.isSafeInteger(v)||v<0)throw Error('Valor inválido: '+label);return v}
function exact64(v,label){if(v<0n||v>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Offset inválido: '+label);return Number(v)}
export function serializedHeader(bytes,size){
 if(bytes.length<48)throw Error('Cabeçalho Unity truncado.');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),format=v.getUint32(8,false);
 if(format!==22)throw Error('Versão serializada '+format+' não suportada (esperada 22).');
 const endianness=v.getUint8(16);if(endianness>1)throw Error('Endianness inválido.');
 const metadataSize=v.getUint32(20,false),fileSize=exact64(v.getBigUint64(24,false),'arquivo'),dataOffset=exact64(v.getBigUint64(32,false),'dados');
 if(fileSize!==size||metadataSize<10||metadataSize>MAX_META||48+metadataSize>dataOffset||dataOffset>fileSize)throw Error('Tamanho/offset Unity inconsistente.');
 return {format,little:endianness===0,metadataSize,fileSize,dataOffset};
}
class Reader{
 constructor(bytes,little,initial=48){this.b=bytes;this.v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);this.little=little;this.p=initial;}
 take(n){requireInt(n,'comprimento');if(this.p+n>this.b.length)throw Error('Metadados Unity truncados.');const p=this.p;this.p+=n;return p}
 u8(){return this.v.getUint8(this.take(1))}
 i16(){return this.v.getInt16(this.take(2),this.little)}
 i32(){return this.v.getInt32(this.take(4),this.little)}
 u32(){return this.v.getUint32(this.take(4),this.little)}
 i64(){return this.v.getBigInt64(this.take(8),this.little)}
 skip(n){this.take(n)}
 align(){this.skip((4-this.p%4)%4)}
 count(max,name){const n=this.i32();if(n<0||n>max)throw Error('Quantidade inválida: '+name);return n}
 str(){const start=this.p;while(this.p<this.b.length&&this.b[this.p]!==0&&this.p-start<65536)this.p++;if(this.p>=this.b.length||this.b[this.p]!==0)throw Error('String Unity inválida.');const s=new TextDecoder('utf-8',{fatal:true}).decode(this.b.subarray(start,this.p));this.p++;return s}
}
function type(r,tree,ref=false){
 const classId=r.i32(),stripped=r.u8(),scriptIndex=r.i16();
 if(stripped>1)throw Error('Flag de tipo inválida.');
 if(classId===114||(ref&&scriptIndex>=0))r.skip(16);
 r.skip(16);
 if(tree){const nodes=r.count(1000000,'nós'),strings=r.count(MAX_META,'strings');r.skip(nodes*32+strings);if(ref){r.str();r.str();r.str();}else r.skip(r.count(MAX_TYPES,'dependências')*4);}
 return {classId,scriptIndex,stripped:!!stripped};
}
export async function indexSerialized(file){
 const header=serializedHeader(new Uint8Array(await file.slice(0,48).arrayBuffer()),file.size);
 const bytes=new Uint8Array(await file.slice(0,48+header.metadataSize).arrayBuffer()),r=new Reader(bytes,header.little);
 const unityVersion=r.str(),platform=r.i32(),treeFlag=r.u8();if(treeFlag>1)throw Error('Flag TypeTree inválida.');
 if(!/^\d+\.\d+\.\d+[a-z]\d+/i.test(unityVersion)&&unityVersion!=='0.0.0')throw Error('Versão Unity inválida.');
 const types=Array.from({length:r.count(MAX_TYPES,'tipos')},()=>type(r,!!treeFlag));
 const objects=[],seen=new Set(),counts=new Map(),n=r.count(MAX_OBJECTS,'objetos');
 for(let i=0;i<n;i++){
  r.align();const pathId=r.i64().toString(),offset=exact64(r.i64(),'objeto')+header.dataOffset,size=r.u32(),typeId=r.i32();
  if(!Number.isSafeInteger(offset)||offset<header.dataOffset||offset+size>header.fileSize||typeId<0||typeId>=types.length||seen.has(pathId))throw Error('Registro de objeto Unity inválido.');
  seen.add(pathId);const classId=types[typeId].classId;counts.set(classId,(counts.get(classId)||0)+1);objects.push({pathId,offset,size,typeId,classId});
 }
 const scripts=r.count(MAX_OBJECTS,'scripts');for(let i=0;i<scripts;i++){r.i32();r.align();r.i64();}
 const externals=[];for(let i=0,n=r.count(MAX_TYPES,'referências externas');i<n;i++){r.str();r.skip(16);const kind=r.i32(),path=r.str();externals.push({kind,path});}
 for(let i=0,n=r.count(MAX_TYPES,'tipos de referência');i<n;i++)type(r,!!treeFlag,true);
 r.str();
 return {header,unityVersion,platform,typeTree:!!treeFlag,types,objects,counts:Object.fromEntries(counts),externals};
}
export const className=id=>({1:'GameObject',4:'Transform',20:'Camera',21:'Material',23:'MeshRenderer',28:'Texture2D',33:'MeshFilter',43:'Mesh',48:'Shader',49:'TextAsset',54:'Rigidbody',64:'MeshCollider',65:'BoxCollider',74:'AnimationClip',81:'AudioListener',82:'AudioSource',83:'AudioClip',95:'Animator',108:'Light',114:'MonoBehaviour',115:'MonoScript',137:'SkinnedMeshRenderer',142:'AssetBundle',223:'Canvas',224:'RectTransform'})[id]||'Class '+id;
export async function inspectPE(file){
 const a=new Uint8Array(await file.slice(0,64).arrayBuffer()),v=new DataView(a.buffer);if(a.length<64||v.getUint16(0,true)!==0x5a4d)throw Error('PE inválido.');
 const p=v.getUint32(60,true);if(p<64||p+24>file.size)throw Error('PE truncado.');
 const b=new DataView(await file.slice(p,p+24).arrayBuffer());if(b.getUint32(0,true)!==0x4550)throw Error('Assinatura PE inválida.');
 const machine=b.getUint16(4,true);return {machine,architecture:({0x8664:'x64',0x14c:'x86',0xaa64:'ARM64'})[machine]||'desconhecida'};
}
export async function inspectIl2Cpp(file){const v=new DataView(await file.slice(0,8).arrayBuffer());if(v.byteLength<8||v.getUint32(0,true)!==0xfab11baf)throw Error('Metadados IL2CPP inválidos.');return {version:v.getUint32(4,true)};}
