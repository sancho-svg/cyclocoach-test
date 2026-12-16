const NAME='cyclocoach-r12v-v1',urls=['index.html','app.mjs','orientation.mjs','tests.mjs'].map(p=>new URL(p,self.registration.scope).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(NAME);await c.addAll(urls)})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=e.request.url,k=u===self.registration.scope?urls[0]:u;if(e.request.method==='GET'&&urls.includes(k))e.respondWith((async()=>await(await caches.open(NAME)).match(k)||new Response('Cache indisponible',{status:503}))())});
