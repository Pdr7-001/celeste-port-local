// Google Picker: autorização por arquivo, sem token em disco.
const $=id=>document.getElementById(id);
const SCOPE='https://www.googleapis.com/auth/drive.file', KEY='celeste-drive-config-v1';
let libs,token=null,tokenUntil=0,picker=null,active=false;
const status=s=>{$('driveStatus').textContent=s;};
function getConfig(){return {client:$('driveClient').value.trim(),key:$('driveKey').value.trim(),project:$('driveProject').value.trim()};}
function valid(c){return /^[\w.-]+\.apps\.googleusercontent\.com$/.test(c.client)&&/^AIza[\w-]{20,}$/.test(c.key)&&/^\d{5,}$/.test(c.project);}
function script(src){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.async=true;s.onload=ok;s.onerror=()=>{s.remove();no(Error('Falha ao carregar Google. Confira a rede.'));};document.head.append(s);});}
function prepare(){
 if(!libs)libs=Promise.all([window.google?.accounts?.oauth2?Promise.resolve():script('https://accounts.google.com/gsi/client'),window.gapi?Promise.resolve():script('https://apis.google.com/js/api.js')]).then(()=>new Promise((ok,no)=>gapi.load('picker',{callback:ok,onerror:()=>no(Error('Google Picker indisponível.')),timeout:20000,ontimeout:()=>no(Error('Google Picker demorou a responder.'))}))).catch(e=>{libs=null;throw e;});
 return libs;
}
async function download(id,access,onProgress){
 const endpoint='https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(id);
 const headers={Authorization:'Bearer '+access};
 const meta=await fetch(endpoint+'?fields=id,name,size,capabilities(canDownload)&supportsAllDrives=true',{headers,cache:'no-store'});
 if(!meta.ok)throw Error('Drive: '+meta.status+'. Autorize novamente e selecione o arquivo.');
 const m=await meta.json();
 if(!/\.zip$/i.test(m.name||''))throw Error('Selecione um arquivo .zip, não RAR/7z ou pasta.');
 if(m.capabilities?.canDownload===false)throw Error('O proprietário não permite download.');
 const max=1024*1024*1024,expected=Number(m.size)||0;
 if(expected>max)throw Error('ZIP maior que 1 GiB.');
 const res=await fetch(endpoint+'?alt=media&supportsAllDrives=true',{headers,cache:'no-store'});
 if(!res.ok||!res.body)throw Error('Download Drive: HTTP '+res.status+'.');
 const reader=res.body.getReader(),chunks=[];let n=0,last=0;
 try{while(true){const r=await reader.read();if(r.done)break;n+=r.value.length;if(n>max)throw Error('ZIP excede o limite de 1 GiB.');chunks.push(r.value);if(n-last>1024*1024){last=n;onProgress(n,expected);}}}finally{await reader.cancel().catch(()=>{});}
 if(expected&&n!==expected)throw Error('Download incompleto. Tente novamente.');
 return new Blob(chunks,{type:'application/zip'});
}
export function initDrive(importZip,canImport){
 let configured;try{configured=JSON.parse(localStorage.getItem(KEY)||'null');}catch{}
 if(configured){$('driveClient').value=configured.client||'';$('driveKey').value=configured.key||'';$('driveProject').value=configured.project||'';}
 function unlock(){active=false;$('chooseDrive').disabled=false;}
 function show(c,access){
  try{
   const p=google.picker;
   picker=new p.PickerBuilder().addView(new p.DocsView(p.ViewId.DOCS)).setOAuthToken(access).setDeveloperKey(c.key).setAppId(c.project).setOrigin(location.origin).setTitle('Selecione o ZIP da sua instalação de Celeste').setCallback(async data=>{
    if(data.action===p.Action.CANCEL){unlock();status('Seleção cancelada.');return;}
    if(data.action!==p.Action.PICKED)return;
    picker?.setVisible(false);picker=null;
    try{if(!canImport())throw Error('Volte ao menu antes de importar.');
     const doc=data.docs?.[0];if(!doc?.id||!/\.zip$/i.test(doc.name||''))throw Error('Selecione um arquivo ZIP.');
     await importZip(()=>download(doc.id,access,(n,t)=>status('Transferindo do Drive: '+Math.round(n/1048576)+' MiB'+(t?' / '+Math.round(t/1048576)+' MiB':''))), 'Google Drive');
     status('Importação concluída. Os recursos ficam no navegador.');
    }catch(e){status(e.message);}finally{unlock();}
   }).build();picker.setVisible(true);
  }catch(e){unlock();status(e.message);}
 }
 $('prepareDrive').onclick=async()=>{
  const c=getConfig();if(!valid(c)){status('Informe Client ID, chave API e número do projeto Google Cloud.');return;}
  try{localStorage.setItem(KEY,JSON.stringify(c));}catch{}
  $('chooseDrive').disabled=true;status('Carregando seletor oficial do Google…');
  try{await prepare();$('chooseDrive').disabled=false;status('Pronto. Clique em Escolher ZIP no Drive para autorizar.');}catch(e){status(e.message);}
 };
 $('chooseDrive').onclick=()=>{
  if(active||!canImport())return;const c=getConfig();if(!valid(c)||!libs){status('Prepare a conexão primeiro.');return;}
  active=true;$('chooseDrive').disabled=true;
  if(token&&Date.now()<tokenUntil){show(c,token);return;}
  try{google.accounts.oauth2.initTokenClient({client_id:c.client,scope:SCOPE,include_granted_scopes:false,callback:r=>{
   if(r.error||!r.access_token){unlock();status('Autorização não concluída: '+(r.error||'sem token'));return;}
   token=r.access_token;tokenUntil=Date.now()+Math.max(0,Number(r.expires_in||0)-60)*1000;show(c,token);
  },error_callback:e=>{unlock();status('Janela de autorização: '+(e.type||'erro'));}}).requestAccessToken({prompt:'consent'});}catch(e){unlock();status(e.message);}
 };
 $('disconnectDrive').onclick=()=>{if(active)return;const old=token;token=null;tokenUntil=0;if(old)google.accounts.oauth2.revoke(old,()=>{});status('Sessão do Drive encerrada. Recursos locais preservados.');};
}
