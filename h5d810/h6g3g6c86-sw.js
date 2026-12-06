const NAME='cyclocoach-c86-v1';const FILES=['h6g3g6c86.html','h6g3g6c86-session.mjs','h6g3g6c86-tests.mjs','h6g3g6c86-ui.mjs','h6g3g6c86-ble.mjs','h6g3g6c86-readers.mjs','h6g3g6c86-sw.js'].map(x=>new URL(x,self.location.href).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(NAME);await c.addAll(FILES.map(url=>new Request(url,{cache:'reload'})));await self.skipWaiting();})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!FILES.includes(e.request.url))return;e.respondWith((async()=>{const c=await caches.open(NAME);return await c.match(e.request)||fetch(e.request);})());});
