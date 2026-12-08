const NAME='cyclocoach-c861-v4f';const FILES=['h6g3g6c861-v4f.html','h6g3g6c861-v4f-ui.mjs','h6g3g6c861-v4f-core.mjs','h6g3g6c861-v4f-readers.mjs','h6g3g6c861-v4f-sw.js','h6g3g6c861-v4f-stability.mjs','h6g3g6c861-v4f-record.mjs'].map(x=>new URL(x,self.location.href).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(NAME);await c.addAll(FILES.map(url=>new Request(url,{cache:'reload'})));await self.skipWaiting();})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!FILES.includes(e.request.url))return;e.respondWith((async()=>{const c=await caches.open(NAME);return await c.match(e.request)||fetch(e.request);})());});
