// BinaryPacker reader written for this project. No network or game code execution.
export function decodeMap(buffer) {
  const v=new DataView(buffer); let p=0, nodes=0, expanded=0;
  const utf=new TextDecoder('utf-8',{fatal:true});
  function read(n,fn){if(p+n>v.byteLength)throw Error('Arquivo truncado');const val=fn(p);p+=n;return val;}
  const u8=()=>read(1,i=>v.getUint8(i)), u16=()=>read(2,i=>v.getUint16(i,true));
  const i16=()=>read(2,i=>v.getInt16(i,true)), i32=()=>read(4,i=>v.getInt32(i,true)), f32=()=>read(4,i=>v.getFloat32(i,true));
  function str(){let n=0;for(let k=0;k<5;k++){const b=u8();n+=(b&127)*2**(7*k);if(!(b&128)){if(n>16777216)throw Error('String muito grande');return read(n,i=>utf.decode(new Uint8Array(buffer,i,n)));}}throw Error('Comprimento inválido');}
  if(!['CELESTE MAP','CELESTE MAPS'].includes(str()))throw Error('Cabeçalho de mapa inválido');
  const name=str(), strings=Array.from({length:u16()},str);
  function lookup(){const i=u16();if(i>=strings.length)throw Error('Índice inválido');return strings[i];}
  function value(){switch(u8()){case 0:return !!u8();case 1:return u8();case 2:return i16();case 3:return i32();case 4:return f32();case 5:return lookup();case 6:return str();case 7:{const n=u16();if(n%2)throw Error('RLE inválido');let s='';for(let i=0;i<n;i+=2){const count=u8(),ch=u8();expanded+=count;if(expanded>32000000)throw Error('RLE muito grande');s+=String.fromCharCode(ch).repeat(count);}return s;}default:throw Error('Tipo de atributo desconhecido');}}
  function element(depth){if(depth>64||++nodes>200000)throw Error('Mapa complexo demais');const tag=lookup(),a=Object.create(null),n=u8();for(let i=0;i<n;i++){const key=lookup();a[key]=value();}const children=Array.from({length:u16()},()=>element(depth+1));return {tag,a,children};}
  const root=element(0);if(p!==v.byteLength)throw Error('Dados extras no mapa');
  const child=(o,k)=>o.children.find(c=>c.tag===k);
  const rooms=(child(root,'levels')?.children||[]).filter(r=>r.tag==='level').map(r=>{
    const {width,height}=r.a, cols=Math.ceil(width/8),rows=Math.ceil(height/8);
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<6||height<10||!Number.isFinite(cols)||!Number.isFinite(rows)||cols<1||rows<1||cols>512||rows>512)throw Error('Dimensão fora do limite');
    const grid=k=>{const lines=String(child(r,k)?.a.innerText??'').replace(/\r/g,'').split('\n');return Array.from({length:rows},(_,y)=>Array.from({length:cols},(_,x)=>lines[y]?.[x]||'0'));};
    const fg=grid('solids'), bg=grid('bg');
    const tiles=Array.from({length:rows},(_,y)=>Array.from({length:cols},(_,x)=>{const c=fg[y][x];return c&&c!=='0'&&c!==' '?1:0;}));
    const entities=(child(r,'entities')?.children||[]).map(e=>({...e.a,entityName:e.a.name,name:e.tag,nodes:e.children.filter(n=>n.tag==='node').map(n=>({...n.a}))}));
    const decals=['bgdecals','fgdecals'].flatMap(layer=>(child(r,layer)?.children||[]).map(e=>({layer,...e.a})));
    const triggers=(child(r,'triggers')?.children||[]).map(e=>({...e.a,name:e.tag}));
    return {decals,triggers,name:String(r.a.name??'Sala'),x:Number(r.a.x)||0,y:Number(r.a.y)||0,width,height,cols,rows,tiles,fg,bg,entities};
  });
  if(!rooms.length)throw Error('Nenhuma sala encontrada');return {name,rooms};
}
