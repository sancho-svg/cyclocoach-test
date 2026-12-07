const NAME='cyclocoach-c861-v4e';const FILES=['h6g3g6c861-v4e.html','h6g3g6c861-v4e-ui.mjs','h6g3g6c861-v4e-core.mjs','h6g3g6c861-v4e-readers.mjs','h6g3g6c861-v4e-sw.js','h6g3g6c861-v4e-stability.mjs','h6g3g6c861-v4e-record.mjs'].map(x=>new URL(x,self.location.href).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(NAME);await c.addAll(FILES.map(url=>new Request(url,{cache:'reload'})));await self.skipWaiting();})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!FILES.includes(e.request.url))return;e.respondWith((async()=>{const c=await caches.open(NAME);return await c.match(e.request)||fetch(e.request);})());});
