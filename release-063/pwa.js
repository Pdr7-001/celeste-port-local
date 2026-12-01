const $=id=>document.getElementById(id);
let deferred=null;
const note=s=>{$('offlineStatus').textContent=s;};
export function initPWA(){
 if(matchMedia('(display-mode: standalone)').matches)$('installApp').hidden=true;
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;$('installApp').hidden=false;});
 $('installApp').addEventListener('click',async()=>{if(deferred){const p=deferred;deferred=null;await p.prompt();await p.userChoice;}else note('Use o menu do navegador → Instalar aplicativo ou Adicionar à tela inicial.');});
 addEventListener('appinstalled',()=>{$('installApp').hidden=true;});
 if(!('serviceWorker' in navigator)){note('Este navegador não oferece modo offline.');return;}
 navigator.serviceWorker.register('./sw.js').then(reg=>{
  const update=()=>{if(reg.waiting&&navigator.serviceWorker.controller){$('updateApp').hidden=false;note('Nova versão disponível. Salve e volte ao menu antes de atualizar.');}};
  update();reg.addEventListener('updatefound',()=>{reg.installing?.addEventListener('statechange',update);});
  $('updateApp').onclick=()=>{if(reg.waiting&&confirm('Aplicar atualização e recarregar?')){navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});reg.waiting.postMessage('activate');}};
  return navigator.serviceWorker.ready;
 }).then(()=>{if($('updateApp').hidden)note('Aplicativo armazenado para uso offline. Importe também os arquivos do jogo.');}).catch(e=>note('Modo offline indisponível: '+e.message));
}
