// R18S-P1 — pinned public assets, isolated scope; no private data in Cache Storage.
const VERSION='R18S-P1',CACHE='cyclocoach-r18s-p1-static-v1';
const ASSETS={
  "banc-r17a-fantome-chronologie/timeline.mjs": "80de220448b446e4ade964a9a82beb8b5056708b",
  "banc-r17n-fantome-preuves-pauses/evidence.mjs": "759d7ada6d3ef51c58707e235e089e4043d84716",
  "banc-r17s-fantome-seuil-minute/stops.mjs": "c48a577eb344516da8352495706c940f59575b10",
  "banc-r17t-fantome-intervalles-arrets/intervals.mjs": "83cd5421e079817e3896b47a14140b7c65ccd5f3",
  "banc-r18o-fantome-test-guide/flow.mjs": "6e0c1393e230c8c0216eee40fcf0966e1ef4ecab",
  "banc-r18q-fantome-progression/match.mjs": "b77e3f09a4477441568d2a4bc1b0a2bd4c9aa448",
  "banc-r18r-fantome-pause-guidee/pause.mjs": "67261e40f8f6c78754161b375ed2c59d4385d4f4",
  "banc-r18s-fantome-simulation-guidee/app.mjs": "0ebabae8abf5b600c4f20ac9735aa37cd3887941",
  "banc-r18s-fantome-simulation-guidee/boot.mjs": "983fb0bbd22296059250c9bf3d08db42e48995f5",
  "banc-r18s-fantome-simulation-guidee/index.html": "a40b2ed3222f96bdfa09fbad0039cd4e580e9dc0",
  "banc-r18s-fantome-simulation-guidee/scenario.mjs": "290e8b6ceff2ee4e0e44b33b32a6a2a2fb70b253",
  "banc-r4p18/historique/a22v3--a11--fit-bridge.mjs": "c4a6f6cf92f9da0e9a9cbdad291bc23f7ca55130",
  "banc-r4p18/historique/a22v3--historique--activity.mjs": "31e0eb6e8dc855bcd86c332ffffbb1941e58400a",
  "banc-r4p18/historique/a22v3--historique--fit.mjs": "812bbde75cad8d9c1787bf3e8a8bc0d7671c9b4a",
  "banc-r5-bilan/global.mjs": "79ca3cba0b6db4c70ec645a3eefacc8950e1195e",
  "banc-r5-chrono/timer.mjs": "870f76b24d7529b50dad9efbabf2897a83eedec7",
  "banc-r5-fit/fit-preview.mjs": "ce6f3e5651078b16d06495e77fd7df9cfc42dda7",
  "banc-r5-intervalles/intervals.mjs": "47420df3bf1d8687b31199669ccafd07f4a62568",
  "banc-r8f2-stockage/storage.mjs": "f47587cc07e53e55d675e9ef5aa3c31726beccd6"
};
const urls=new Map(Object.entries(ASSETS).map(([p,h])=>[new URL('../'+p,self.registration.scope).href,h]));
const page=new URL('index.html',self.registration.scope).href,endpoint=new URL('__manifest__',self.registration.scope).href;
async function valid(response,expected){
 if(!response?.ok||response.type==='opaque')return false;
 const bytes=new Uint8Array(await response.clone().arrayBuffer()),prefix=new TextEncoder().encode('blob '+bytes.length+'\0'),all=new Uint8Array(prefix.length+bytes.length);
 all.set(prefix);all.set(bytes,prefix.length);const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',all)),b=>b.toString(16).padStart(2,'0')).join('');return hash===expected;
}
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const request=e.request;if(request.method!=='GET')return;
 if(request.url===endpoint){e.respondWith(new Response(JSON.stringify({version:VERSION,cache:CACHE,assets:ASSETS}),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}}));return}
 let url=request.url;
 if(request.mode==='navigate'){const u=new URL(url);if(u.origin===new URL(page).origin&&(u.pathname===new URL(page).pathname||u.pathname===new URL(self.registration.scope).pathname))url=page}
 const sha=urls.get(url);if(!sha)return;
 e.respondWith((async()=>{
  const cache=await caches.open(CACHE),r=await cache.match(url);
  if(await valid(r,sha))return r;
  try{
   if(self.navigator.onLine!==false){
    const fresh=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(18000)});
    if(await valid(fresh,sha)){await cache.put(url,fresh.clone());return fresh}
   }
  }catch{}
  return new Response('Ressource hors connexion absente ou altérée. Repréparation nécessaire.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
 })());
});
