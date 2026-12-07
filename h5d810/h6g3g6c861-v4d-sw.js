const NAME='cyclocoach-c861-v4d';const FILES=['h6g3g6c861-v4d.html','h6g3g6c861-v4d-ui.mjs','h6g3g6c861-v4d-core.mjs','h6g3g6c861-v4d-readers.mjs','h6g3g6c861-v4d-sw.js','h6g3g6c861-v4d-stability.mjs'].map(x=>new URL(x,self.location.href).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(NAME);await c.addAll(FILES.map(url=>new Request(url,{cache:'reload'})));await self.skipWaiting();})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!FILES.includes(e.request.url))return;e.respondWith((async()=>{const c=await caches.open(NAME);return await c.match(e.request)||fetch(e.request);})());});
