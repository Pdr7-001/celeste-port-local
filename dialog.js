// Local dialogue metadata; no original dialogue is distributed.
export function parseDialog(text){
 const out=new Map();let key=null,lines=[];
 const flush=()=>{if(key)out.set(key,lines.join('\n'));};
 for(const line of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
  if(/^\s*#/.test(line))continue;
  const m=/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/i.exec(line);
  if(m){flush();key=m[1].toUpperCase();lines=[m[2]];}else if(key)lines.push(line);
 }flush();return out;
}
export async function loadDialog(files){
 const find=name=>files.find(f=>f.webkitRelativePath?.replace(/\\/g,'/').toLowerCase().endsWith('/content/dialog/'+name)||f.webkitRelativePath?.replace(/\\/g,'/').toLowerCase()==='content/dialog/'+name);
 const en=find('english.txt'),pt=find('brazilian portuguese.txt')||find('portuguese.txt')||find('portuguese brazil.txt');const read=async f=>f&&f.size<=8*1024*1024?parseDialog(await f.text()):new Map();
 const [english,portuguese]=await Promise.all([read(en).catch(()=>new Map()),read(pt).catch(()=>new Map())]);return new Map([...english,...[...portuguese].filter(([,v])=>v.trim())].filter(([,v])=>v.trim()));
}
const people={granny:['Vovó','characters/oldlady/idle00'],theo:['Theo','characters/theo/theo00'],oshiro:['Oshiro','characters/oshiro/oshiro24'],evil:['Badeline','characters/badeline/sleep00'],badeline:['Badeline','characters/badeline/sleep00'],bird:['Pássaro','characters/bird/idle00']};
export function npcInfo(e,chapter=-1){
 const tag=String(e.name||'').toLowerCase(),id=String(e.npc||'').toLowerCase();
 if(tag!=='npc'&&tag!=='everest/npc'&&!['bird','granny','theo','oshiro','badeline'].includes(tag))return null;
 const kind=(id||tag).split('_')[0],person=people[kind];if(!person)return null;
 let keys=[];
 if(e.dialogId||e.dialog)keys.push(String(e.dialogId||e.dialog).toUpperCase());
 if(chapter===0&&kind==='granny')keys.push('CH0_GRANNY');
 if(chapter===1&&kind==='theo')keys.push('CH1_THEO_A');
 return {kind,label:person[0],sprite:person[1],keys:[...new Set(keys)]};
}
export function dialoguePages(raw,dict,name='Madeline',fallback=''){
 const pages=[];let speaker=fallback,text='';
 const flush=()=>{const value=text.replace(/\s+/g,' ').trim();if(value){let rest=value;while(rest.length>145){let i=rest.lastIndexOf(' ',145);if(i<1)i=145;pages.push({speaker,text:rest.slice(0,i)});rest=rest.slice(i).trim();}if(rest)pages.push({speaker,text:rest});}text='';};
 for(const token of String(raw||'').split(/(\[[^\]\n]+\]|\{[^}]+\})/g)){
  if(token.startsWith('[')&&token.endsWith(']')){flush();const id=token.slice(1,-1).trim().split(/\s+/)[0].toLowerCase();speaker=id==='madeline'||id==='player'?name:people[id]?.[0]||id.toUpperCase();}
  else if(token.startsWith('{')&&token.endsWith('}')){const cmd=token.slice(1,-1).trim();if(/^(page|break|anchor\b)/i.test(cmd))flush();else if(cmd==='n')text+=' ';else if(cmd.startsWith('+')){const key=cmd.slice(1).toUpperCase();text+=key==='MADELINE'?name:String(dict.get(key)||'').replace(/\{[^}]*\}|\[[^\]]*\]/g,'').trim();}}
  else text+=token;
 }flush();return pages;
}
export function nearbyNPC(items,x,y,chapter){return items.map(e=>({e,info:npcInfo(e,chapter),distance:Math.hypot(e.x-x,e.y-y)})).filter(o=>o.info&&o.distance<=28).sort((a,b)=>a.distance-b.distance)[0]||null;}
