const NAME='cyclocoach-c861-v4a';const FILES=['h6g3g6c861-v4a.html','h6g3g6c861-v4a-ui.mjs','h6g3g6c861-v4a-core.mjs','h6g3g6c861-v4a-readers.mjs','h6g3g6c861-v4a-sw.js'].map(x=>new URL(x,self.location.href).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(NAME);await c.addAll(FILES.map(url=>new Request(url,{cache:'reload'})));await self.skipWaiting();})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!FILES.includes(e.request.url))return;e.respondWith((async()=>{const c=await caches.open(NAME);return await c.match(e.request)||fetch(e.request);})());});
