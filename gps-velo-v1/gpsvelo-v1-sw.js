const base='https://sancho-svg.github.io/cyclocoach-test/gps-velo-v1/', name='cyclocoach-gps-velo-v1';
const assets=['gpsvelo-v1.html','gpsvelo-v1-ui.mjs','gpsvelo-v1-session.mjs','gpsvelo-v1-gps.mjs','gpsvelo-v1-motion.mjs','gpsvelo-v1-wake.mjs','gpsvelo-v1-sw.js'].map(x=>base+x);
const correct=self.location.href===base+'gpsvelo-v1-sw.js'&&self.registration.scope===base;
self.addEventListener('install',e=>e.waitUntil((async()=>{if(!correct)throw Error('Scope interdit');const c=await caches.open(name);await c.addAll(assets.map(u=>new Request(u,{cache:'reload',credentials:'same-origin'})));await self.skipWaiting();})()));
self.addEventListener('activate',e=>{if(correct)e.waitUntil(self.clients.claim());});
self.addEventListener('fetch',e=>{if(!correct||e.request.method!=='GET'||!assets.includes(e.request.url))return;e.respondWith((async()=>{const c=await caches.open(name);return await c.match(e.request.url)||fetch(e.request);})());});
