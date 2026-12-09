const NAME='cyclocoach-bt-gps-sim23c',BASE='h6g3g6-bt-gps-sim23c';const FILES=[BASE+'.html',BASE+'-core.mjs',BASE+'-ui.mjs',BASE+'-sw.js',BASE+'-voice.mjs',BASE+'-feedback.mjs',BASE+'-experiment.mjs',BASE+'-recovery.mjs',BASE+'-gear.mjs'].map(x=>new URL(x,self.location.href).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(NAME);await c.addAll(FILES.map(url=>new Request(url,{cache:'reload'})));await self.skipWaiting();})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!FILES.includes(e.request.url))return;e.respondWith((async()=>{const c=await caches.open(NAME);return await c.match(e.request)||fetch(e.request);})());});
