// R18X-P2 — pinned public assets, isolated scope; no private data in Cache Storage.
const VERSION='R18X-P2',CACHE='cyclocoach-r18x-p2-static-v1';
const ASSETS={
  "banc-r17a-fantome-chronologie/timeline.mjs": "80de220448b446e4ade964a9a82beb8b5056708b",
  "banc-r17l-fantome-horloge-observee/timeline.mjs": "799cf12d69f61508bcd4730fa2fb14cf6bb05d1e",
  "banc-r17m-fantome-gps-lacunes/probe.mjs": "5f16a19e9066d31f7dd64591e73233b285106cf3",
  "banc-r17n-fantome-preuves-pauses/evidence.mjs": "759d7ada6d3ef51c58707e235e089e4043d84716",
  "banc-r17s-fantome-seuil-minute/stops.mjs": "c48a577eb344516da8352495706c940f59575b10",
  "banc-r17t-fantome-intervalles-arrets/intervals.mjs": "83cd5421e079817e3896b47a14140b7c65ccd5f3",
  "banc-r18x-fantome-capture-prospective/app.mjs": "8f1bb3fc0c96638ae61a390a0214ee774aa99130",
  "banc-r18x-fantome-capture-prospective/boot.mjs": "1ea0aab5215be3d54c6b1726d1bcda7029a4f12a",
  "banc-r18x-fantome-capture-prospective/corroborate.mjs": "5b9b7d5200ed195d6f2655178c7d2b8a80bda9fc",
  "banc-r18x-fantome-capture-prospective/index.html": "018d042dc50e66271bd7095178400c281111ae60",
  "banc-r18x-fantome-capture-prospective/recorder.mjs": "1ccba57a09552591b1b5dd6b4b610d73f698a1e8",
  "banc-r18x-fantome-capture-prospective/store.mjs": "0611279e9f2c8b145c958bf875852f17a6a7f1d1",
  "banc-r18x-fantome-capture-prospective/worker.mjs": "0f6c14cfa24894a4addc657ccb1f221941adeb28",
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
