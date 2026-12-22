self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
 const url = new URL(e.request.url);
 if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
 // Let the browser stream same-origin game runtime data and byte ranges directly.
 if(e.request.destination===''&&url.href.startsWith(self.registration.scope+'runtime/'))return;
 e.respondWith((async () => {
  const res = await fetch(e.request);
  if (res.type === 'opaque' || res.type === 'opaqueredirect') return res;
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  const nullBody = res.status === 204 || res.status === 205 || res.status === 304;
  return new Response(nullBody ? null : res.body, {
   status: res.status,
   statusText: res.statusText,
   headers: h
  });
 })());
});
