// Curated registry. The launch adapter never imports commercial game assets.
export const catalog = Object.freeze([
  Object.freeze({id:'celeste', title:'Celeste Web', alias:'celeste', art:'summit', version:'v0.6.4', genre:'Plataforma 2D', platform:'pc', runtime:'web-external', url:'https://pdr7-001.github.io/celeste-port-local/', repository:'https://github.com/Pdr7-001/celeste-port-local', description:'Projeto independente de plataforma 2D com importação de recursos locais.', formats:['Pasta','ZIP / RAR','Cache local','Controle'], published:'2026-12-02'}),
  Object.freeze({id:'stardew', title:'Stardew Valley Web', alias:'vale web stardew valley', art:'valley', version:'v33', genre:'Simulação / RPG 2D', platform:'pc', runtime:'web-external', url:'https://pdr7-001.github.io/stardew-web/', repository:'https://github.com/Pdr7-001/stardew-web', description:'Projeto Vale Web: exploração, agricultura e expedições em um motor independente.', formats:['Pasta','ZIP / RAR / 7Z','Cache local'], published:'2026-12-02'}),
  Object.freeze({id:'circuit', title:'Nexus Circuit', alias:'arcade teste streaming', art:'circuit', version:'v1', genre:'Labirinto / arcade original', platform:'web', runtime:'web-external', url:'https://pdr7-001.github.io/celeste-port-local/nexus/circuit/', repository:'https://github.com/Pdr7-001/celeste-port-local/tree/main/nexus/circuit', description:'Jogo original com pacote de fases baixado e verificado automaticamente.', formats:['Sem importação','Streaming','Controle'], published:'2026-12-21'}),
  Object.freeze({id:'miside',title:'MiSide',alias:'miside unity terror',art:'miside',version:'Runtime experimental',genre:'Terror psicológico 3D',platform:'pc',runtime:'windows-direct',url:'https://pdr7-001.github.io/celeste-port-local/nexus/windows/',repository:'https://github.com/Pdr7-001/celeste-port-local/tree/main/nexus/windows',description:'Execução local do jogo Unity x64 com WebAssembly e WebGPU. Importe a instalação original uma vez.',formats:['Sem cadastro','ZIP / RAR','Windows x64','WebGPU'],published:'2026-12-22'})
]);
export const runtimeAdapters = Object.freeze({
 'windows-direct': Object.freeze({embedded:false, external:true, resolve(game){const canonical=catalog.find(g=>g.id===game.id);if(!canonical||canonical.url!==game.url)throw Error('Projeto não cadastrado');return canonical.url;}}),
 'web-external': Object.freeze({embedded:true, external:true, resolve(game){const canonical=catalog.find(g=>g.id===game.id);if(!canonical||canonical.url!==game.url)throw Error('Projeto não cadastrado');return canonical.url;}})
});
export function selectCatalog({view='biblioteca',filter='all',search='',favorites=[],recent=[]}={}){
 const q=search.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const result=catalog.filter(g=>(filter==='all'||g.platform===filter)&&(!q||[g.title,g.alias,g.genre].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(q))&&(view!=='favoritos'||favorites.includes(g.id))&&(view!=='historico'||recent.some(r=>r.id===g.id)));
 return view==='historico'?result.sort((a,b)=>(recent.find(r=>r.id===b.id)?.at||0)-(recent.find(r=>r.id===a.id)?.at||0)):result;
}
export function addRecent(recent,id,at=Date.now()){if(!catalog.some(g=>g.id===id))return recent;return [{id,at},...recent.filter(r=>r.id!==id)].slice(0,20)}
