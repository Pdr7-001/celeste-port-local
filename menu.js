import {chapters,chapterFiles,newSlot,readSlots,writeSlots,menuEdges,finishChapter,nextChapter} from './campaign.js';
// The menu owns navigation and local save slots. The engine owns simulation.
export function createMenu(api){
 const $=id=>document.getElementById(id),body=$('menuBody'),notice=$('menuNotice');
 let slots=readSlots(localStorage),slotIndex=-1,view='title',backView='main',files=[],selected=0,previous={},busy=false,pending=null;
 const slot=()=>slots[slotIndex]||null;
 const say=text=>{notice.textContent=text;};
 function persist(){try{writeSlots(localStorage,slots);return true;}catch(e){say('Não foi possível salvar no navegador: '+e.message);return false;}}
 function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
 function button(text,fn,sub='',disabled=false,cls=''){const b=el('button',text,cls);b.type='button';b.disabled=disabled;if(sub)b.append(el('small',sub));b.addEventListener('click',()=>{if(busy)return;try{Promise.resolve(fn()).catch(e=>say(e.message));}catch(e){say(e.message);}});return b;}
 function buttons(){return [...body.querySelectorAll('button:not(:disabled)')];}
 function focus(i=0){const bs=buttons();if(!bs.length)return;selected=(i+bs.length)%bs.length;bs.forEach((b,j)=>b.classList.toggle('selected',j===selected));bs[selected].focus({preventScroll:true});bs[selected].scrollIntoView({block:'nearest',inline:'nearest'});}
 body.addEventListener('focusin',e=>{const n=buttons().indexOf(e.target);if(n>=0){selected=n;buttons().forEach((b,i)=>b.classList.toggle('selected',i===n));}});
 function layout(title,description){body.replaceChildren(el('h2',title,'menu-title'));if(description)body.append(el('p',description,'menu-note'));const list=el('div',null,'menu-list');body.append(list);return list;}
 function show(next){view=next;selected=0;say('');api.showMenu();render();}
 function render(){let list;switch(view){
 case 'title':body.replaceChildren(el('h1','CELESTE','brand'),el('p','PORT LOCAL','brand-sub'));list=el('div',null,'menu-list');body.append(list);list.append(button('Pressione ✕ ou Enter',()=>show('main'),'Iniciar',false,'primary'));break;
 case 'main':list=layout('Menu principal','Uma montanha, uma jornada.');list.append(button('Jogar',()=>show('slots'),'Novo jogo ou continuar',false,'primary'),button('Opções',()=>{backView='main';show('options');}),button('Laboratório de mapas',()=>api.lab(),'Explore qualquer mapa sem alterar a campanha'),button('Tela de abertura',()=>show('title')));break;
 case 'slots':list=layout('Escolha seu arquivo','Três espaços de save independentes, guardados neste navegador.');slots.forEach((s,i)=>list.append(button(s?`${i+1}. ${s.name}`:`${i+1}. Novo jogo`,()=>{slotIndex=i;show(s?'slot':'name');},s?`${chapters[s.checkpoint?.chapter??s.unlocked]?.title||'Prólogo'} · ${s.completed.length} capítulos concluídos`:'Começar pelo prólogo')));list.append(button('Voltar',()=>show('main')));break;
 case 'name':list=layout('Como deseja se chamar?','Use o nome padrão ou escreva outro.');{const input=el('input',null,'nameInput');input.id='saveName';input.maxLength=24;input.value='Madeline';input.setAttribute('aria-label','Nome do arquivo');body.insertBefore(input,list);list.append(button('Começar aventura',()=>{slots[slotIndex]=newSlot(input.value);persist();return start(0,true);},'Iniciar na primeira sala do prólogo',false,'primary'),button('Voltar',()=>show('slots')));}break;
 case 'slot':{const s=slot();if(!s){show('slots');return;}list=layout(s.name,'Seu progresso na montanha.');list.append(button('Continuar',()=>start(s.checkpoint?.chapter??s.unlocked,false),s.checkpoint?`${chapters[s.checkpoint.chapter]?.title} · ${s.checkpoint.room}`:chapters[s.unlocked]?.title,false,'primary'),button('Selecionar capítulo',()=>show('chapters')),button('Excluir arquivo',()=>show('delete'),'Apaga apenas este save do port'),button('Voltar',()=>show('slots')));break;}
 case 'delete':list=layout('Excluir este arquivo?','Esta ação não altera os saves do jogo instalado.');list.append(button('Cancelar',()=>show('slot'),'',false,'primary'),button('Excluir definitivamente',()=>{slots[slotIndex]=null;persist();show('slots');}));break;
 case 'chapters':list=layout('A montanha','Capítulos liberados ao avançar.');list.classList.add('chapter-scroll');chapterFiles(files).forEach((c,i)=>list.append(button(c.title,()=>start(i,false),`${c.subtitle}${slot().completed.includes(i)?' · Concluído':slot().assisted.includes(i)?' · Avançado com ajuda':i>slot().unlocked?' · Bloqueado':''}${files.length&&!c.available?' · Arquivo não encontrado':''}`,i>slot().unlocked||(files.length>0&&!c.available))));list.append(button('Voltar',()=>show('slot')));break;
 case 'import':list=layout('Carregue o jogo','Importe sua cópia do Celeste uma vez por navegador. No modo Visitante os dados podem desaparecer ao fechar a sessão.');list.append(button('Importar do Google Drive',()=>api.drive(),'ZIP privado · requer configuração inicial do Google',false,'primary'),button('Importar ZIP',()=>api.zip(),'Arquivo compactado · sem extrair manualmente'),button('Selecionar pasta do Celeste',()=>api.pick(),'Pasta original com Content'),button('Voltar',()=>{pending=null;show('slot');}));break;
 case 'intro':list=layout('Prólogo','A viagem chega ao pé da montanha. Aqui começa sua subida.');list.append(button('Começar a subida',()=>launchPending(),'Setas ou analógico para mover · ✕ para pular',false,'primary'),button('Voltar',()=>{pending=null;show('slot');}));break;
 case 'complete':{const s=slot();list=layout('Capítulo encerrado',s.assisted.includes(lastCompleted)&&!s.completed.includes(lastCompleted)?'Avanço assistido registrado.':'Conclusão registrada no seu arquivo.');list.append(button(lastCompleted===chapters.length-1?'Rejogar último capítulo':'Continuar a jornada',()=>start(Math.min(lastCompleted+1,chapters.length-1),false),chapters[Math.min(lastCompleted+1,chapters.length-1)]?.title,false,'primary'),button('Mapa de capítulos',()=>show('chapters')),button('Menu principal',()=>show('main')));break;}
 case 'options':list=layout('Opções','Preferências locais do navegador.');list.append(button('Pasta do jogo',()=>api.assets()),button('Importar ZIP',()=>api.zip()),button('Importar do Google Drive',()=>api.drive()),button('Controle e zona morta',()=>api.controller()),button('Som',()=>api.toggleSound(),'Efeitos sintetizados'),button('Tela cheia',()=>api.fullscreen()),button('Voltar',()=>show(backView)));break;
 }focus();}
 let lastCompleted=-1;
 async function start(chapter,intro){if(busy||!slot()||!Number.isInteger(chapter)||chapter<0||chapter>=chapters.length||chapter>slot().unlocked)return;pending={chapter,intro};if(!files.some(f=>f.name.toLowerCase()===chapters[chapter].file.toLowerCase())){show('import');if(files.length)say('Mapa necessário não encontrado: '+chapters[chapter].file);return;}if(intro){show('intro');return;}await launchPending();}
 async function launchPending(){if(!pending||busy)return;const {chapter}=pending;busy=true;say('Carregando mapa original…');try{await api.play(chapter,slot().records[chapter]||null);view='playing';pending=null;api.saveNow?.();}catch(e){say('Não foi possível abrir o capítulo: '+e.message);}finally{busy=false;}}
 function filesReady(f){files=f;if(view==='import'&&pending&&files.some(x=>x.name.toLowerCase()===chapters[pending.chapter].file.toLowerCase())){if(pending.intro)show('intro');else launchPending();}else if(view==='import')say('A pasta não contém '+chapters[pending?.chapter??0].file+'.');else if(view==='chapters')render();}
 function save(chapter,checkpoint){const s=slot();if(!s||view!=='playing')return;s.records[chapter]={...checkpoint,chapter};s.checkpoint={chapter,room:checkpoint.room};s.updated=Date.now();persist();}
 async function complete(chapter,assisted=false){
  if(!slot()||view!=='playing'||busy)return false;
  finishChapter(slot(),chapter,assisted);lastCompleted=chapter;persist();
  const next=nextChapter(chapter,files);
  if(next===null){show('complete');return false;}
  busy=true;view='transition';
  try{await api.play(next,slot().records[next]||null);view='playing';pending=null;api.saveNow?.();return true;}
  catch(e){show('complete');say('Não foi possível carregar automaticamente: '+e.message);return false;}
  finally{busy=false;}
 }
 function back(){if(busy)return;switch(view){case 'main':show('title');break;case 'slots':show('main');break;case 'slot':case 'name':show('slots');break;case 'chapters':case 'delete':case 'intro':case 'import':pending=null;show('slot');break;case 'options':show(backView);break;case 'complete':show('main');break;default:break;}}
 function poll(input){const {now,pressed}=menuEdges(input,previous);previous=now;if(view==='playing'||$('front').hidden||busy)return;if(pressed.up||pressed.left)focus(selected-1);if(pressed.down||pressed.right)focus(selected+1);if(pressed.back){back();return;}if(pressed.ok)buttons()[selected]?.click();}
 document.addEventListener('keydown',e=>{if($('front').hidden||view==='playing'||busy||e.target.tagName==='INPUT')return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();focus(selected+(['ArrowUp','ArrowLeft'].includes(e.code)?-1:1));}else if(e.code==='Escape'){e.preventDefault();back();}else if(e.code==='KeyC'||e.code==='KeyX'){e.preventDefault();if(e.code==='KeyC')buttons()[selected]?.click();else back();}});
 return {show,filesReady,save,complete,poll,back,get view(){return view;},get slot(){return slot();},get busy(){return busy;}};
}
