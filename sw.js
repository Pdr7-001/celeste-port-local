const SCOPE=self.registration.scope;
const PREFIX='celeste-port-shell:'+SCOPE+':';
const CACHE=PREFIX+'0.6.1';
const FILES=["index.html","core.wasm","manifest.webmanifest","icon-192.png","icon-512.png","release-061/main.js","release-061/art.js","release-061/campaign.js","release-061/dialog.js","release-061/gamepad.js","release-061/map.js","release-061/menu.js","release-061/route.js","release-061/safety.js","release-061/portable.js","release-061/pwa.js","release-061/zip.js","release-061/visual.js","release-061/hair.js","release-061/berry.js","release-061/boot.js","release-061/style.css"];
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(FILES.map(f=>new Request(new URL(f,SCOPE),{cache:'reload'})));})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==CACHE)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener('message',e=>{if(e.data==='activate')e.waitUntil(self.skipWaiting());});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||!u.href.startsWith(SCOPE))return;const rel=u.pathname.slice(new URL(SCOPE).pathname.length);const file=e.request.mode==='navigate'&&(!rel||rel==='index.html')?'index.html':rel;if(!FILES.includes(file))return;e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(new URL(file,SCOPE))||fetch(e.request);})());});
