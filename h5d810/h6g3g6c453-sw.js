const CACHE='cyclocoach-g6c453-return-display-v1';
const assets=["h6g3g6c453.html", "h6g3g6c453-sw.js", "h6g3g6c453-ui.mjs", "h6g3g6c451-voice.mjs", "h6g3g6c451-tests.mjs", "h6g3g6c453-nav.mjs", "h6g3g6c45-manoeuvres.mjs", "h6g3g6c45-reroute.mjs", "h6g3g6c45-local.mjs", "h6g3g6c45-strategy-ui.mjs", "h6g3g6c453-tests.mjs", "h6g3g6c442-ui.mjs", "h6g3g6c442-network.mjs", "h6g3g6c442-tests.mjs", "h6g3g6c44-map.mjs", "h6g3g6c44-tests.mjs", "h6g3g6c43-strategy.mjs", "h6g3g6c43-tests.mjs", "h6g3g6c42-relief.mjs", "h6g3g6c42-ui.mjs", "h6g3g6c42-tests.mjs", "h6g3g6c41-gpx.mjs", "h6g3g6c41-tests.mjs"].map(x=>new URL(x,self.location.href).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(assets.map(u=>new Request(u,{cache:'reload',credentials:'same-origin'})));await self.skipWaiting();})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
const page=assets[0];
function cacheKey(request){if(request.method!=='GET')return null;const u=new URL(request.url);if(request.mode==='navigate'&&u.origin+u.pathname===page)return page;return assets.includes(u.href)?u.href:null;}
self.addEventListener('fetch',e=>{const key=cacheKey(e.request);if(key)e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(key)||fetch(e.request);})());});
