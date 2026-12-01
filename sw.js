const SCOPE=self.registration.scope;
const PREFIX='celeste-port-shell:'+SCOPE+':';
const CACHE=PREFIX+'0.5.7';
const FILES=['index.html','style.css','main.js','art.js','campaign.js','dialog.js','gamepad.js','map.js','menu.js','route.js','safety.js','portable.js','pwa.js','zip.js','visual.js','hair.js','core.wasm','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(FILES.map(f=>new Request(new URL(f,SCOPE),{cache:'reload'})));})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==CACHE)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener('message',e=>{if(e.data==='activate')e.waitUntil(self.skipWaiting());});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||!u.href.startsWith(SCOPE))return;const rel=u.pathname.slice(new URL(SCOPE).pathname.length);const file=e.request.mode==='navigate'&&(!rel||rel==='index.html')?'index.html':rel;if(!FILES.includes(file))return;e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(new URL(file,SCOPE))||fetch(e.request);})());});
