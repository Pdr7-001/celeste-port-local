(()=>{const $=id=>document.getElementById(id),buttons=[$('globalFullscreen'),$('fullscreen')].filter(Boolean),notice=$('fullscreenNotice');
function sync(){const active=!!document.fullscreenElement;for(const b of buttons){b.textContent=active?'Sair da tela cheia':'⛶ Tela cheia';b.setAttribute('aria-pressed',String(active));}}
async function toggle(){try{notice.textContent='';if(document.fullscreenElement)await document.exitFullscreen();else if($('app').requestFullscreen)await $('app').requestFullscreen();else throw Error('Tela cheia indisponível neste navegador.');if(!$('playPanel').hidden)$('screen').focus({preventScroll:true});}catch(e){notice.textContent=e.message||'Tela cheia indisponível.';}sync();}
window.celesteFullscreen=toggle;for(const b of buttons)b.addEventListener('click',toggle);document.addEventListener('fullscreenchange',sync);sync();
$('bootRetry').onclick=()=>location.reload();
const timer=setTimeout(()=>{if($('bootStatus'))$('bootStatus').textContent='Carregamento demorado. Recarregue se o menu não aparecer.';if($('bootRetry'))$('bootRetry').hidden=false;},15000);
import('./main.js').then(()=>clearTimeout(timer)).catch(e=>{clearTimeout(timer);const status=$('bootStatus')||$('menuNotice');status.textContent='Não foi possível iniciar: '+(e.message||String(e));if($('bootRetry'))$('bootRetry').hidden=false;console.error(e);});
})();