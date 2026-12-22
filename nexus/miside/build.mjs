const types = Object.freeze({loader:'.loader.js',framework:'.framework.js',data:'.data',code:'.wasm'});
const pathOf = f => String(f.webkitRelativePath || f.name).replaceAll('\\','/');
export async function inspectBuild(files){
 const list=Array.from(files||[]), paths=list.map(pathOf);
 if(!list.length)throw Error('Nenhum arquivo selecionado.');
 const candidates=paths.filter(p=>/\.loader\.js$/i.test(p));
 if(!candidates.length){
  if(paths.some(p=>/\.exe$|(^|\/)UnityPlayer\.dll$/i.test(p)))throw Error('Instalação Windows detectada. EXE e DLL não são builds WebGL.');
  throw Error('Arquivo .loader.js não encontrado.');
 }
 if(candidates.length!==1)throw Error('Selecione somente uma build WebGL.');
 const stem=candidates[0].slice(0,-types.loader.length), selected={};
 if(paths.some(p=>/(^|\/)StreamingAssets\//i.test(p)))throw Error('Esta build usa StreamingAssets externos, ainda não suportados.');
 for(const [key,suffix] of Object.entries(types)){
  const matches=list.filter(f=>pathOf(f)===stem+suffix);
  if(matches.length!==1){
   if(paths.some(p=>p.startsWith(stem+suffix+'.')))throw Error('Build comprimida. Exporte a build Web com Compression Format Disabled.');
   throw Error('Arquivo obrigatório ausente ou duplicado: '+stem+suffix);
  }
  if(!matches[0].size)throw Error('Arquivo vazio: '+matches[0].name);
  selected[key]=matches[0];
 }
 const bytes=new Uint8Array(await selected.code.slice(0,8).arrayBuffer());
 if(bytes.length!==8||![0,97,115,109,1,0,0,0].every((v,i)=>bytes[i]===v))throw Error('Cabeçalho WebAssembly inválido.');
 const loader=await selected.loader.slice(0,8*1024*1024).text();
 if(!/\bcreateUnityInstance\b/.test(loader))throw Error('Loader Unity moderno não reconhecido.');
 return Object.freeze({name:stem.split('/').pop(),files:Object.freeze(selected)});
}
