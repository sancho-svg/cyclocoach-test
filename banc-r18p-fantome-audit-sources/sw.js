// R18P-P1 — pinned public assets, isolated scope; no private data in Cache Storage.
const VERSION='R18P-P1',CACHE='cyclocoach-r18p-p1-static-v1';
const ASSETS={
  "banc-r10h-local-calendar/local.mjs": "d7b381071eb855ff48d0d7ff168b091bd69a5753",
  "banc-r17a-fantome-chronologie/timeline.mjs": "80de220448b446e4ade964a9a82beb8b5056708b",
  "banc-r17l-fantome-horloge-observee/timeline.mjs": "799cf12d69f61508bcd4730fa2fb14cf6bb05d1e",
  "banc-r17m-fantome-gps-lacunes/probe.mjs": "5f16a19e9066d31f7dd64591e73233b285106cf3",
  "banc-r17n-fantome-preuves-pauses/evidence.mjs": "759d7ada6d3ef51c58707e235e089e4043d84716",
  "banc-r17s-fantome-seuil-minute/stops.mjs": "c48a577eb344516da8352495706c940f59575b10",
  "banc-r17t-fantome-intervalles-arrets/intervals.mjs": "83cd5421e079817e3896b47a14140b7c65ccd5f3",
  "banc-r17v-fantome-bornes-observees/review.mjs": "1d2dba46fea9aab5002e5e930bd65d141980262d",
  "banc-r18o-fantome-test-guide/flow.mjs": "6e0c1393e230c8c0216eee40fcf0966e1ef4ecab",
  "banc-r18p-fantome-audit-sources/app.mjs": "f5146a2f7b1d1898ffbf1781c6d031bf0b0b5315",
  "banc-r18p-fantome-audit-sources/audit.mjs": "5e105cfe3708d89c941cc310c56ec070b01e3f3e",
  "banc-r18p-fantome-audit-sources/boot.mjs": "7dc5e7c1a5ddeb77d00c8ec8dc35024f14c2bc29",
  "banc-r18p-fantome-audit-sources/client.mjs": "c0859d89db0f75eb176f5cd4b81118b935d8aa38",
  "banc-r18p-fantome-audit-sources/index.html": "70d79830524cb6cc894f6cbe5515ed9b61961526",
  "banc-r18p-fantome-audit-sources/worker.mjs": "e218bcbc150e0246fedc523cd4efb47209072046",
  "banc-r4p18/historique/a22v3--a11--fit-bridge.mjs": "c4a6f6cf92f9da0e9a9cbdad291bc23f7ca55130",
  "banc-r4p18/historique/a22v3--historique--activity.mjs": "31e0eb6e8dc855bcd86c332ffffbb1941e58400a",
  "banc-r4p18/historique/a22v3--historique--fit.mjs": "812bbde75cad8d9c1787bf3e8a8bc0d7671c9b4a",
  "banc-r5-bilan/global.mjs": "79ca3cba0b6db4c70ec645a3eefacc8950e1195e",
  "banc-r5-cadences/cadences.mjs": "0b3d7031ce772c3ce289affb2ba769117419d4d1",
  "banc-r5-chrono/timer.mjs": "870f76b24d7529b50dad9efbabf2897a83eedec7",
  "banc-r5-fit/fit-preview.mjs": "ce6f3e5651078b16d06495e77fd7df9cfc42dda7",
  "banc-r5-intervalles/intervals.mjs": "47420df3bf1d8687b31199669ccafd07f4a62568",
  "banc-r7-cadences/repeatability.mjs": "1329fbae2a974ae36afb99e41a7c118c1f2f70f0",
  "banc-r7b-cadences-fines/cohorts.mjs": "2a2d1435dc1a68a10775ca4988f5784a7b60be1a",
  "banc-r7g-chrono/quantization.mjs": "74f6c6b4b681cdbc77543a57078a0036e0bfb459",
  "banc-r8a-inventaire/inventory.mjs": "fd106f9f3682c6927dc84b461dae02b1d8b32cca",
  "banc-r8b-sources/zip.mjs": "b0ea55f633f13994bcb304af5d9877864747f654",
  "banc-r8c2-preuves/evidence.mjs": "19c8e6158870c4a19fee20df154be37ab3e78b5f",
  "banc-r8c2-preuves/sources.mjs": "644d72b7903b4d4a6f8d4aa57cdb170b692f9a67",
  "banc-r8d-plan/plan.mjs": "d4114daf12d0cc99806ef286003cf44a82778f2c",
  "banc-r8e-parametres/settings.mjs": "9d92fdcc981d49847603a48e5a83e268680e3590",
  "banc-r8f2-stockage/sources.mjs": "71b5d687b9b6723ab968acbddd69bc6b8541c038",
  "banc-r8f2-stockage/storage.mjs": "f47587cc07e53e55d675e9ef5aa3c31726beccd6",
  "banc-r8h-durees/timing.mjs": "47596dfe8d2cb8453cbd731f0de3b9912f206564",
  "banc-r8j-comparaisons/pairs.mjs": "f035efa66c85b1a4c7bc09299dd694a5d19bd732",
  "banc-r8k-audit/audit.mjs": "42c7e9947b66bc785fa9be656b5dcc9b650084b5",
  "banc-r8k-audit/cohorts.mjs": "eb7dc6d45bbe284db11348f5c4608dbf161a3ace",
  "banc-r8l-puissance/power.mjs": "4f10968cf8b0f37ef6ab8116236211017320532c",
  "banc-r8n-indice/load.mjs": "3271add4c71f916c0126e1dbae5bbf6681a2c90d",
  "banc-r8o-derive/drift.mjs": "d6cd5d0698c5b6f102169d5aa79332ad2cc6c2f2",
  "banc-r8o-derive/reader.mjs": "056aa97b4b1b082d6f6408563369446b3cb4eaab",
  "banc-r9a-contexte/bridge.mjs": "2481d1e6f1c0ca54fc18db39feaccee94ac7545f",
  "banc-r9a-contexte/context.mjs": "51375bcc5d19c0467bc53b9377e23fd92870b569",
  "banc-r9b-actualisation/refresh.mjs": "aef905d451d0a915d6962e08b73478096b9c1cd2",
  "banc-r9b2-fit/single.mjs": "e9b6eefffe9a05a47716e9e97c463b67f6d1d32a",
  "banc-r9c-evolution/evolution.mjs": "301c3b6efd90fc289ef7ee5e4d26e8e3e4f86311",
  "banc-r9d-coach/review.mjs": "01717e8cc79e855db0e81951a1027806a63a3ce4",
  "banc-r9f-generation/store.mjs": "56d5dc1a485879a37e7fb1a9c2e0d1a69bced5f3",
  "banc-r9g-context/reader.mjs": "7f91c5bd2184ec73785f2be510eaf44ab995e1e6",
  "banc-r9h-journal/ledger.mjs": "ffa4abd8d6360faed4e00f4c5014673e36378eeb",
  "banc-r9i-journal/store.mjs": "35d76ae4ed104647b6d4594b57f93dbd35df5189",
  "banc-r9j-collection/bridge.mjs": "870930fa7617da36efb3eff4b3e179bfea9297b9",
  "banc-r9j-collection/collection.mjs": "5ee9e4c3873f13706c926fa0acfc1ba013498d65",
  "banc-r9j-collection/reader.mjs": "13727d792355023149663fc48a642645bb016ccc",
  "banc-r9k-storage/store.mjs": "37570e431dbb9271a0fa77cd0ed8183897c56a66",
  "banc-r9l-direct/reader.mjs": "6bad60731ac9cb1648067b2b99ce495812c81c49",
  "banc-r9m-import/import.mjs": "78e50b4a6073701667b1a69d51ab48e4c3dd1582"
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
