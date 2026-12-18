// Only the static R21M scripts and document listed at build time.
importScripts('./liste.js');
const cacheName='cyclocoach-r21m-lecture-'+self.inventory.version;
const base=self.registration.scope;
const allowed=new Map(self.inventory.items.map(([p,h])=>[new URL(p,base).href,h]));
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
async function valid(r,hash){
 return r?.status===200&&!r.redirected&&hex(await crypto.subtle.digest('SHA-256',await r.arrayBuffer()))===hash;
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const queue=[...allowed],entries=[];
 async function obtain(){
  while(queue.length){
   const [url,h]=queue.shift();
  const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(35000)});
  if(!await valid(r.clone(),h))throw Error('integrity');
   entries.push([url,r]);
  }
 }
 await Promise.all(Array.from({length:6},obtain));
 const cache=await caches.open(cacheName);
 await Promise.all(entries.map(([url,r])=>cache.put(url,r)));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const url=e.request.url===base?new URL('index.html',base).href:e.request.url;
 if(!allowed.has(url))return;
 e.respondWith((async()=>{
  const r=await (await caches.open(cacheName)).match(url);
  if(await valid(r?.clone(),allowed.get(url)))return r;
  return new Response('Cache non vérifié. Réactive Internet et prépare à nouveau cette page.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});
 })());
});
self.addEventListener('message',e=>{
 if(e.data!=='R21M-CHECK'||!e.ports[0])return;
 e.waitUntil((async()=>{
  try{
   const cache=await caches.open(cacheName);
   const list=await Promise.all([...allowed].map(async([url,h])=>valid(await cache.match(url),h)));
   e.ports[0].postMessage({ready:list.every(Boolean),count:list.length});
  }catch{e.ports[0].postMessage({ready:false})}
 })());
});
