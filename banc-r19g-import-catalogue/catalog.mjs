// R19G, isolated catalog. Atomic bundle transaction + shared/exclusive cross-context locks.
import {inspectBundle,abortCheck,compareMeta,DEFAULT_MAX_BUNDLE} from './bundle.mjs';
import {verifyPack,buildCandidateGraph,validBox,DEFAULT_MAX_PACK_BYTES} from '../banc-r19e-cartes-multizones/package.mjs';
const ok=(x,m)=>{if(!x)throw Error(m);};
const hex=/^[a-f0-9]{64}$/;
const idOK=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$/.test(x);
const metaOK=m=>m&&idOK(m.id)&&validBox(m.bbox)&&Number.isSafeInteger(m.bytes)&&m.bytes>0&&typeof m.sha256==='string'&&hex.test(m.sha256);
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const done=t=>new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=()=>reject(t.error??Error('transaction-aborted'));t.onerror=()=>{};});
async function transact(db,mode,fn,signal){
 abortCheck(signal);const tx=db.transaction(['meta','payload'],mode),completion=done(tx);completion.catch(()=>{});
 const cancel=()=>{try{tx.abort();}catch{}};
 signal?.addEventListener('abort',cancel,{once:true});
 try{abortCheck(signal);const value=await fn(tx.objectStore('meta'),tx.objectStore('payload'));await completion;return value;}
 catch(e){cancel();try{await completion;}catch{}abortCheck(signal);throw e;}
 finally{signal?.removeEventListener('abort',cancel);}
}
async function lockSet(prefix,ids,mode,signal){
 ok(globalThis.navigator?.locks?.request,'web-locks-unavailable');
 const releases=[],requests=[];let releasePromise;
 const release=()=>releasePromise??=(async()=>{for(const f of releases.reverse())f();await Promise.allSettled(requests);})();
 try{
  for(const id of [...ids].sort()){
   abortCheck(signal);
   let begin,deny,unlock;
   const entered=new Promise((res,rej)=>{begin=res;deny=rej;});const hold=new Promise(res=>{unlock=res;});
   // Fail promptly if occupied; never wait for a cyclist's active use to finish.
   const request=navigator.locks.request(prefix+id,{mode,ifAvailable:true},async lock=>{
    if(!lock){deny(Error('pack-in-use'));return;}
    begin();await hold;
   }).catch(deny);requests.push(request);
   await entered;releases.push(unlock);abortCheck(signal);
  }
  return release;
 }catch(e){await release();throw e;}
}
export async function openBundleCatalog(name,{maxPackBytes=DEFAULT_MAX_PACK_BYTES,maxTotalBytes=256*1024*1024,maxLoadBytes=32*1024*1024,maxBundleBytes=DEFAULT_MAX_BUNDLE}={}){
 ok(typeof name==='string'&&/^cyclocoach-map-r19g-[a-zA-Z0-9_.-]{1,120}$/.test(name),'invalid-catalog-name');
 ok(globalThis.navigator?.locks?.request,'web-locks-unavailable');
 for(const v of [maxPackBytes,maxTotalBytes,maxLoadBytes,maxBundleBytes])ok(Number.isSafeInteger(v)&&v>0,'invalid-budget');
 const r=indexedDB.open(name,1);r.onupgradeneeded=()=>{r.result.createObjectStore('meta',{keyPath:'id'});r.result.createObjectStore('payload',{keyPath:'id'});};
 const db=await req(r);db.onversionchange=()=>db.close();let active=0,closed=false;
 const prefix=name+':';
 const checkOpen=()=>ok(!closed,'catalog-closed');
 const use=async(ids,mode,signal,fn)=>{
  checkOpen();active++;let release;
  try{release=await lockSet(prefix,ids,mode,signal);return await fn();}
  finally{await release?.();active--;}
 };
 return {
  close(){ok(!active,'catalog-in-use');closed=true;db.close();},
  async list(){checkOpen();return transact(db,'readonly',async meta=>{const ms=await req(meta.getAll());ok(ms.every(metaOK),'invalid-catalog-metadata');return ms;});},
  async installBundle(raw,{expectedShas={},signal,onProgress=()=>{}}={}){
   checkOpen();ok(expectedShas&&typeof expectedShas==='object'&&!Array.isArray(expectedShas),'invalid-replacement-map');
   const expected=new Map(Object.entries(expectedShas));ok([...expected].every(([id,sha])=>idOK(id)&&hex.test(sha)),'invalid-replacement-map');
   const {records,summary}=await inspectBundle(raw,{maxPackBytes,maxBundleBytes,signal,onProgress});
   const ids=records.map(r=>r.meta.id);ok([...expected.keys()].every(id=>ids.includes(id)),'unexpected-replacement-id');
   abortCheck(signal);
   return use(ids,'exclusive',signal,async()=>{
    onProgress({phase:'transaction',done:0,total:ids.length});abortCheck(signal);
    const result=await transact(db,'readwrite',async(meta,payload)=>{
     const all=await req(meta.getAll());ok(all.every(metaOK),'invalid-catalog-metadata');const existing=new Map(all.map(m=>[m.id,m]));
     let projected=all.reduce((s,m)=>s+m.bytes,0),idempotent=0;const write=[];
     for(const r of records){
      const old=existing.get(r.meta.id),expect=expected.get(r.meta.id);
      if(old?.sha256===r.meta.sha256){ok(expect===undefined||expect===old.sha256,'stale-replacement');ok(compareMeta(old,r.meta),'catalog-data-mismatch');
       // Idempotence is not a claim that stored payload bytes remain healthy:
       // re-store the freshly verified bytes atomically.
       idempotent++;write.push(r);continue;}
      ok((old?.sha256??null)===(expect??null),'stale-replacement');
      projected+=r.meta.bytes-(old?.bytes??0);write.push(r);
     }
     ok(projected<=maxTotalBytes,'catalog-quota');abortCheck(signal);
     let completed=0;
     for(const r of write){abortCheck(signal);await req(payload.put({id:r.meta.id,raw:r.raw}));await req(meta.put(r.meta));onProgress({phase:'transaction',done:++completed,total:ids.length});abortCheck(signal);}
     return {...summary,installedOrReplaced:records.length-idempotent,alreadyPresent:idempotent,totalCatalogBytes:projected,transactionCommitted:true};
    },signal);
    // Transaction has now committed; do not throw on post-commit cancellation.
    return result;
   });
  },
  async remove(id,{expectedSha}={}){
   ok(idOK(id)&&typeof expectedSha==='string'&&hex.test(expectedSha),'invalid-removal');
   return use([id],'exclusive',undefined,async()=>transact(db,'readwrite',async(meta,payload)=>{
    const old=await req(meta.get(id));ok(old&&old.sha256===expectedSha,'stale-removal');
    await req(meta.delete(id));await req(payload.delete(id));
   }));
  },
  async acquire(ids){
   checkOpen();ok(Array.isArray(ids)&&ids.length>0&&ids.length<=64&&new Set(ids).size===ids.length&&ids.every(idOK),'invalid-pack-selection');
   active++;let unlock,releasePromise;
   const release=()=>releasePromise??=(async()=>{await unlock?.();active--;})();
   try{
    unlock=await lockSet(prefix,ids,'shared');
    const records=await transact(db,'readonly',async(meta,payload)=>{
     const ms=await Promise.all(ids.map(id=>req(meta.get(id))));ok(ms.every(Boolean),'missing-pack');ok(ms.every(metaOK),'invalid-catalog-metadata');
     ok(ms.reduce((s,m)=>s+m.bytes,0)<=maxLoadBytes,'working-set-limit');
     const ps=await Promise.all(ids.map(id=>req(payload.get(id))));ok(ps.every(Boolean),'missing-payload');return ms.map((m,i)=>({meta:m,raw:ps[i].raw}));
    });
    const bodies=[];for(const r of records){const v=await verifyPack(r.raw,{maxBytes:maxPackBytes});ok(compareMeta(v.meta,r.meta),'catalog-data-mismatch');bodies.push(v.body);}
    return {graph:buildCandidateGraph(bodies),release};
   }catch(e){await release();throw e;}
  }
 };
}
