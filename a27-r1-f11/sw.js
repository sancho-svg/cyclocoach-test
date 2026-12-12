import {createCachePolicy} from './cache-core.mjs';
import {entries,cacheName} from './cache-manifest.mjs';
const manifestEntry={"path": "cache-manifest.mjs", "bytes": 26621, "sha256": "b3514e8ea7919265d15097e906a2058c446f51763124529032fa40f5ee6aa06a"};
const policy=createCachePolicy({scope:self.registration.scope,entries:[...entries,manifestEntry],name:cacheName,caches:self.caches,fetcher:(...a)=>fetch(...a)});
self.addEventListener('install',event=>event.waitUntil(policy.install()));
// No skipWaiting, no claim or cache deletion of other versions. Reload after activation.
self.addEventListener('fetch',event=>event.respondWith(policy.serve(event.request).catch(()=>new Response('Cache indisponible',{status:503}))));
self.addEventListener('message',event=>{if(event.data?.type!=='audit-f11'||!event.ports?.[0])return;event.waitUntil(policy.audit().then(a=>event.ports[0].postMessage({...a,cacheName}),()=>event.ports[0].postMessage({ok:false,cacheName,total:entries.length+1,error:'audit impossible'})));});
