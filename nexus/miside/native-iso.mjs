// Hierarchical ISO 9660 + Joliet data disc using Blob extents to avoid copying game bytes.
const BLOCK=2048, GiB=1024**3, pad=n=>(BLOCK-n%BLOCK)%BLOCK, blocks=n=>Math.ceil(n/BLOCK);
const ascii=s=>Uint8Array.from(s,x=>x.charCodeAt(0)), utf16=s=>{const a=new Uint8Array(s.length*2),v=new DataView(a.buffer);for(let i=0;i<s.length;i++)v.setUint16(i*2,s.charCodeAt(i),false);return a};
const both16=(v,o,x)=>{v.setUint16(o,x,true);v.setUint16(o+2,x,false)};
const both32=(v,o,x)=>{v.setUint32(o,x,true);v.setUint32(o+4,x,false)};
function nameOK(s){return s.length>0&&s.length<=64&&!Array.from(s).some(x=>x.length>1)&&s!=='.'&&s!=='..'&&!/[\\/:;*?"<>|\x00-\x1f\uD800-\uDFFF]/u.test(s)&&!/[. ]$/.test(s);}
function node(name,parent,file=null){return {name,parent,file,children:new Map(),alias:'',lba:[0,0],size:[0,0],index:0};}
function tree(files){
 const root=node('',null), all=[];
 if(!files.length||files.length>20000)throw Error('Selecione entre 1 e 20 mil arquivos.');
 let total=0;
 for(const file of files){
  const p=String(file.webkitRelativePath||file.name).replaceAll('\\','/').split('/');
  if(p.length>32||p.some(x=>!nameOK(x)))throw Error('Caminho não representável no formato Joliet: '+p.join('/'));
  if(!Number.isSafeInteger(file.size)||file.size>0xffffffff||file.size<0||(total+=file.size)>8*GiB)throw Error('Limite ISO: 4 GiB por arquivo e 8 GiB de dados.');
  let dir=root;
  for(let i=0;i<p.length;i++){
   const key=p[i].toUpperCase(),last=i===p.length-1;let n=dir.children.get(key);
   if(n){if(n.name!==p[i]||last||n.file)throw Error('Caminho duplicado ou conflito de nomes: '+p.join('/'));}
   else{n=node(p[i],dir,last?file:null);dir.children.set(key,n);if(last)all.push(n);}
   dir=n;
  }
 }
 const dirs=[root];root.index=1;
 for(let i=0;i<dirs.length;i++){
  const d=dirs[i];let serial=0;
  for(const n of d.children.values()){
   n.alias=(n.file?'F':'D')+(++serial).toString(16).toUpperCase().padStart(7,'0');
   if(n.file){const ext=n.name.split('.').pop().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,3);if(ext)n.alias+='.'+ext;}
   else{n.index=dirs.length+1;dirs.push(n);}
  }
 }
 if(dirs.length>65535)throw Error('Diretórios demais.');
 return {root,dirs,all};
}
const id=(n,j)=>j?utf16(n.name+(n.file?';1':'')):ascii(n.alias+(n.file?';1':''));
const dirid=(n,j)=>n.parent?id(n,j):Uint8Array.of(0);
const recordLen=b=>33+b.length+(b.length%2===0?1:0);
function dirRecords(n,j){
 const r=[{n,b:Uint8Array.of(0)},{n:n.parent||n,b:Uint8Array.of(1)}];
 // ISO 9660 directories are sorted on the identifier bytes.
 const children=[...n.children.values()].map(n=>({n,b:id(n,j)}));
 children.sort((a,b)=>{for(let i=0;i<Math.min(a.b.length,b.b.length);i++){if(a.b[i]!==b.b[i])return a.b[i]-b.b[i];}return a.b.length-b.b.length;});
 return [...r,...children];
}
function dirSize(n,j){let p=0;for(const {b} of dirRecords(n,j)){const l=recordLen(b);if(p%BLOCK+l>BLOCK)p+=pad(p);p+=l;}return p+pad(p);}
function rec(n,b,j){
 const a=new Uint8Array(recordLen(b)),v=new DataView(a.buffer);
 a[0]=a.length;both32(v,2,n.lba[j]);both32(v,10,n.file?n.file.size:n.size[j]);a.set([126,1,1,0,0,0,0],18);a[25]=n.file?0:2;both16(v,28,1);a[32]=b.length;a.set(b,33);return a;
}
function directory(n,j){
 const a=new Uint8Array(n.size[j]);let p=0;
 for(const item of dirRecords(n,j)){const r=rec(item.n,item.b,j);if(p%BLOCK+r.length>BLOCK)p+=pad(p);a.set(r,p);p+=r.length;}
 return a;
}
function tablesize(dirs,j){return dirs.reduce((sum,n)=>{const len=dirid(n,j).length;return sum+8+len+(len%2);},0);}
function table(dirs,j,le,size){const a=new Uint8Array(size+pad(size)),v=new DataView(a.buffer);let p=0;for(const n of dirs){const b=dirid(n,j);a[p]=b.length;v.setUint32(p+2,n.lba[j],le);v.setUint16(p+6,n.parent?.index||1,le);a.set(b,p+8);p+=8+b.length+(b.length%2);}return a;}
function desc(root,j,total,sz,little,big){
 const a=new Uint8Array(BLOCK),v=new DataView(a.buffer);a[0]=j?2:1;a.set(ascii('CD001'),1);a[6]=1;
 for(const [o,len,value] of [[8,32,'NEXUS'],[40,32,'MISIDE_MEDIA']]){
  const b=j?utf16(value.padEnd(len/2)):ascii(value.padEnd(len));a.set(b,o);
 }
 both32(v,80,total);if(j)a.set(ascii('%/E'),88);both16(v,120,1);both16(v,124,1);both16(v,128,BLOCK);
 both32(v,132,sz);v.setUint32(140,little,true);v.setUint32(148,big,false);a.set(rec(root,Uint8Array.of(0),j),156);
 for(const [offset,len] of [[190,128],[318,128],[446,128],[574,128],[702,37],[739,37],[776,37]])a.fill(32,offset,offset+len);
 for(const o of [813,830,847,864])a.set(ascii('0000000000000000'),o);
 a[881]=1;return a;
}
export function createNativeISO(files){
 const {root,dirs,all}=tree(Array.from(files));let lba=19;
 const sizes=[tablesize(dirs,0),tablesize(dirs,1)], le=[],be=[];
 for(let j=0;j<2;j++){le[j]=lba;lba+=blocks(sizes[j]);be[j]=lba;lba+=blocks(sizes[j]);}
 for(let j=0;j<2;j++)for(const d of dirs){d.size[j]=dirSize(d,j);d.lba[j]=lba;lba+=blocks(d.size[j]);}
 for(const f of all){f.lba=[lba,lba];lba+=blocks(f.file.size);}
 const end=new Uint8Array(BLOCK);end[0]=255;end.set(ascii('CD001'),1);end[6]=1;
 const parts=[new Uint8Array(16*BLOCK),desc(root,0,lba,sizes[0],le[0],be[0]),desc(root,1,lba,sizes[1],le[1],be[1]),end];
 for(let j=0;j<2;j++)parts.push(table(dirs,j,true,sizes[j]),table(dirs,j,false,sizes[j]));
 for(let j=0;j<2;j++)for(const d of dirs)parts.push(directory(d,j));
 for(const f of all)parts.push(f.file,new Uint8Array(pad(f.file.size)));
 const blob=new Blob(parts,{type:'application/x-iso9660-image'});
 if(blob.size!==lba*BLOCK)throw Error('Tamanho da imagem ISO inconsistente.');
 return blob;
}
