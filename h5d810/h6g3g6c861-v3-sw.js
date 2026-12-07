const NAME='cyclocoach-c861-v3';const FILES=['h6g3g6c861-v3.html','h6g3g6c861-session.mjs','h6g3g6c861-v3-tests.mjs','h6g3g6c861-v3-ui.mjs','h6g3g6c861-v3-ble.mjs','h6g3g6c861-readers.mjs','h6g3g6c861-v3-sw.js','h6g3g6c861-v3-known.mjs'].map(x=>new URL(x,self.location.href).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(NAME);await c.addAll(FILES.map(url=>new Request(url,{cache:'reload'})));await self.skipWaiting();})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!FILES.includes(e.request.url))return;e.respondWith((async()=>{const c=await caches.open(NAME);return await c.match(e.request)||fetch(e.request);})());});
