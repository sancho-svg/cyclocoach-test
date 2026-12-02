const CACHE='cyclocoach-g6c41-import-v1';
const assets=['h6g3g6c41.html','h6g3g6c41-gpx.mjs','h6g3g6c41-tests.mjs','h6g3g6c41-sw.js'].map(x=>new URL(x,self.location.href).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(assets.map(u=>new Request(u,{cache:'reload',credentials:'same-origin'})));await self.skipWaiting();})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method==='GET'&&assets.includes(e.request.url))e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(e.request)||fetch(e.request);})());});
