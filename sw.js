const SCOPE=self.registration.scope;
const PREFIX='celeste-port-shell:'+SCOPE+':';
const CACHE=PREFIX+'0.6.2';
const FILES=["index.html","core.wasm","manifest.webmanifest","icon-192.png","icon-512.png","release-062/main.js","release-062/art.js","release-062/campaign.js","release-062/dialog.js","release-062/gamepad.js","release-062/map.js","release-062/menu.js","release-062/route.js","release-062/safety.js","release-062/portable.js","release-062/pwa.js","release-062/zip.js","release-062/visual.js","release-062/hair.js","release-062/berry.js","release-062/access.js","release-062/boot.js","release-062/style.css"];
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(FILES.map(f=>new Request(new URL(f,SCOPE),{cache:'reload'})));})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==CACHE)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener('message',e=>{if(e.data==='activate')e.waitUntil(self.skipWaiting());});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||!u.href.startsWith(SCOPE))return;const rel=u.pathname.slice(new URL(SCOPE).pathname.length);const file=e.request.mode==='navigate'&&(!rel||rel==='index.html')?'index.html':rel;if(!FILES.includes(file))return;e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(new URL(file,SCOPE))||fetch(e.request);})());});
