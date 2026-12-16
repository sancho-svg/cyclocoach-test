// R18L-P1 — pinned public assets, isolated scope; no private data in Cache Storage.
const VERSION='R18L-P1',CACHE='cyclocoach-r18l-p1-static-v1';
const ASSETS={
  "banc-r10d-daily-history/daily.mjs": "fdc5454ad1b57339cb94429d1e083cab09a13eb6",
  "banc-r10e-calendar/calendar.mjs": "2618fe3f1fddede8a2e5baa7d13e4a1b5e1fa953",
  "banc-r10h-local-calendar/local.mjs": "d7b381071eb855ff48d0d7ff168b091bd69a5753",
  "banc-r10i-local-load/partition.mjs": "616ab1ae5ba6af9bcc3a02b22e789b03191d5854",
  "banc-r10j-local-coverage/coverage.mjs": "2f671f8727144e9f49d0fcd48ea0b0dc1a822a01",
  "banc-r10k-load-bounds/bounds.mjs": "21ed8d02b29883618909b25689cea3149cbb5c48",
  "banc-r10l-timer-audit/audit.mjs": "e6f92cd6281f65e53bb7f7bf66c1dd3df9658af7",
  "banc-r10l-timer-audit/reader.mjs": "6ffc32eaeb9e3ac18693c77dc93728e602f74ef6",
  "banc-r10m-conditional-load/conditional.mjs": "ad5e18e82b84b5f6964558d1b8037ec38cab7577",
  "banc-r10n-local-trends/trends.mjs": "995ad1e00ef44d82cd3fa521dac0b740bd7d9667",
  "banc-r10o-local-confirmations/bridge.mjs": "8ddac31baad5b220a0b52653165bd2520ba8ba54",
  "banc-r10o-local-confirmations/ledger.mjs": "17a5a455bf6e3c08f91451a4f66a269b8bdeb7ab",
  "banc-r10r-training-context/context.mjs": "6aa027af9816c9ce016c3de3dbdcccd31ea56c93",
  "banc-r10s-wellbeing-journal/journal.mjs": "ae2b10a20df63e270a84e05ad1c1e27d12956297",
  "banc-r11i-durees/duration.mjs": "6432dd73ace23a0dac4a473b14e10b712fee02e1",
  "banc-r11n-disponibilites/availability.mjs": "3b0b18e292cac2d4ad7e953cee6f96fdb95a2050",
  "banc-r11q-planning/planning.mjs": "939f6750ba3145765801a8173205fbc11da14ea9",
  "banc-r14a-rendez-vous/appointments.mjs": "277e03ac7956b8a7f3e3c9bb688a92225cef36ad",
  "banc-r14c-charge-ponderee/evidence.mjs": "d2cc98d07633a97352bf60efb9fec53b5a2a4225",
  "banc-r14k-recuperation-journal/wellbeing.mjs": "68346d4f66579972efe936782acb67c76f018879",
  "banc-r14z-calendrier-repos/rest.mjs": "2c5ef2a64fb82cc70d2dc4855ea23fac8557cf84",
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
  "banc-r9m-import/import.mjs": "78e50b4a6073701667b1a69d51ab48e4c3dd1582",
  "banc-r16r-tableau-coach/model.mjs": "2ddebbbae2e86aea47c2ed8c97227b9c05d2a84b",
  "banc-r16c-contexte-rendezvous/context.mjs": "24f724bac54d97bb5161571cea0b7bbb26990673",
  "banc-r16a-registre-rendezvous/register.mjs": "f109a90e8bd4b1ce554083ba2274e0f64e9d32b6",
  "banc-r16b-stockage-rendezvous/store.mjs": "32810a50fc69a4f3e7e22cb5a3a226959faa47cc",
  "banc-r16s-comparaisons-locales/comparisons.mjs": "df19f28931022c63bd24780a2941bece64c6ffb9",
  "banc-r15z-consolidation/context.mjs": "17907563e9786bea4ad6cbeed50679bf0595aa61",
  "banc-r15u-lecture-reelle/reader.mjs": "24143eed01b6d57bd58519407cb624f83c5066f9",
  "banc-r15v-couverture/coverage.mjs": "09becb180f85b60b9531d8423ba405821deffcbb",
  "banc-r15h-reference-enregistree/reference.mjs": "b047c562511effdc9a247ece319377b03235e60d",
  "banc-r16w-lecture-unique/reader.mjs": "f6c55ca556aad84510ce0abfea46b954643248cb",
  "banc-r16y-integrite-reutilisation/session.mjs": "d5b6dd3d6e167d5da0305fd99f31279515907336",
  "banc-r18l-fantome-hors-connexion/index.html": "bc78a103b8f623b6e498132d4f80a4bb06ca16e9",
  "banc-r18l-fantome-hors-connexion/app.mjs": "34e1d931348425046bc70177d2b98fd8c8549a00",
  "banc-r18l-fantome-hors-connexion/boot.mjs": "46f27af6f57930268b1d9247fa58fe41dda4ea24",
  "banc-r18k-fantome-preparation-locale/prepare.mjs": "f165e980353b52496c45406e553389987274af95",
  "banc-r18j-fantome-original-verifie/session.mjs": "ff1cbe1e8a8f9b9d318ec80a85b0fa91bb786db5",
  "banc-r18j-fantome-original-verifie/resolve.mjs": "ae48168d4b479438d66fc53e87a7ef1b52671e83",
  "banc-r18i-fantome-references-privees/inventory.mjs": "346cdf7a5e64148cb67cfa2fce4e3ecc4779c0ec",
  "banc-r18i-fantome-references-privees/geometry.mjs": "74e2bd32e7263d3812cc8c9f5cf5620092fb2821",
  "banc-r17v-fantome-bornes-observees/review.mjs": "1d2dba46fea9aab5002e5e930bd65d141980262d",
  "banc-r17m-fantome-gps-lacunes/probe.mjs": "5f16a19e9066d31f7dd64591e73233b285106cf3",
  "banc-r17t-fantome-intervalles-arrets/intervals.mjs": "83cd5421e079817e3896b47a14140b7c65ccd5f3",
  "banc-r17n-fantome-preuves-pauses/evidence.mjs": "759d7ada6d3ef51c58707e235e089e4043d84716",
  "banc-r17a-fantome-chronologie/timeline.mjs": "80de220448b446e4ade964a9a82beb8b5056708b",
  "banc-r8g-lecture/reader.mjs": "6e87b72de50574e90392467a14f782af04cc6813",
  "banc-r17l-fantome-horloge-observee/timeline.mjs": "799cf12d69f61508bcd4730fa2fb14cf6bb05d1e",
  "banc-r17s-fantome-seuil-minute/stops.mjs": "c48a577eb344516da8352495706c940f59575b10"
};
const urls=new Map(Object.entries(ASSETS).map(([p,h])=>[new URL('../'+p,self.registration.scope).href,h]));
const page=new URL('index.html',self.registration.scope).href;
async function valid(response,expected){
 if(!response?.ok||response.type==='opaque')return false;
 const bytes=new Uint8Array(await response.clone().arrayBuffer());
 const prefix=new TextEncoder().encode('blob '+bytes.length+'\0'),all=new Uint8Array(prefix.length+bytes.length);
 all.set(prefix);all.set(bytes,prefix.length);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',all)),b=>b.toString(16).padStart(2,'0')).join('');
 return hash===expected;
}
async function verify(){
 const cache=await caches.open(CACHE);let checked=0;
 for(const [url,sha] of urls){if(!await valid(await cache.match(url),sha))throw Error('ressource absente ou divergente : '+new URL(url).pathname.split('/').at(-1));checked++}
 return {version:VERSION,ok:true,checked,total:urls.size};
}
let pending=null;
function prepare(){
 if(pending)return pending;
 pending=(async()=>{
  const cache=await caches.open(CACHE);
  for(const [url,sha] of urls){
   if(await valid(await cache.match(url),sha))continue;
   const response=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error'});
   if(!await valid(response,sha))throw Error('version divergente : '+new URL(url).pathname.split('/').at(-1));
   await cache.put(url,response);
  }
  return verify();
 })().finally(()=>{pending=null});
 return pending;
}
self.addEventListener('install',e=>e.waitUntil(prepare().then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',e=>{
 const port=e.ports[0];if(!port||e.source?.url!==page||!['prepare','verify'].includes(e.data?.type))return;
 e.waitUntil((e.data.type==='prepare'?prepare():verify()).then(r=>port.postMessage(r),err=>port.postMessage({version:VERSION,ok:false,reason:String(err.message).slice(0,160)})));
});
self.addEventListener('fetch',e=>{
 const request=e.request;if(request.method!=='GET')return;
 const url=request.url,sha=urls.get(url);if(!sha)return;
 e.respondWith((async()=>{
  const cache=await caches.open(CACHE),r=await cache.match(url);
  if(await valid(r,sha))return r;
  // Recovery is limited to the exact public pinned asset, never a private request.
  try{
   if(self.navigator.onLine!==false){
    const fresh=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error'});
    if(await valid(fresh,sha)){await cache.put(url,fresh.clone());return fresh}
   }
  }catch{}
  return new Response('Ressource hors connexion absente ou altérée. Repréparation nécessaire.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
 })());
});
