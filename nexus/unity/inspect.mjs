import {indexSerialized,inspectPE,inspectIl2Cpp} from './serialized.mjs';
export const pathOf=f=>String(f.webkitRelativePath||f.name).replaceAll('\\','/');
export const unityPath=p=>/(^|\/)(?:[^/]+\.assets|level\d+|globalgamemanagers|global-metadata\.dat|UnityPlayer\.dll|GameAssembly\.dll|[^/]+\.exe)$/i.test(p);
export async function inspectUnity(files,progress=()=>{}){
 const all=Array.from(files), candidates=all.filter(f=>unityPath(pathOf(f))), reports=[],errors=[],binaries=[];let metadata=null;
 for(let i=0;i<candidates.length;i++){const f=candidates[i],path=pathOf(f);
  try{
   if(/global-metadata\.dat$/i.test(path)){metadata=await inspectIl2Cpp(f);}
   else if(/\.(exe|dll)$/i.test(path)){binaries.push({path,...await inspectPE(f)});}
   else{const index=await indexSerialized(f);reports.push({path,unityVersion:index.unityVersion,format:index.header.format,typeTree:index.typeTree,objects:index.objects.length,counts:index.counts,externals:index.externals.length});}
  }catch(e){errors.push({path,message:e.message});}
  progress(i+1,candidates.length);
 }
 if(!reports.length)throw Error('Nenhum arquivo Unity serializado v22 reconhecido. '+(errors[0]?.message||'Selecione a instalação completa ou a pasta _Data.'));
 const counts={};for(const row of reports)for(const [id,n] of Object.entries(row.counts))counts[id]=(counts[id]||0)+n;
 return {files:reports,binaries,metadata,errors,counts,versions:[...new Set(reports.map(r=>r.unityVersion))],objects:reports.reduce((s,r)=>s+r.objects,0)};
}