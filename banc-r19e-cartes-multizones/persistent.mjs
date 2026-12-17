// IndexedDB : métadonnées et corps séparés, écriture/rollback atomiques.
// Banc sans navigation active. Les leases sont locales à l'instance;
// une exclusivité inter-onglets reste obligatoire avant intégration réelle.
import {verifyPack,buildCandidateGraph,validBox,DEFAULT_MAX_PACK_BYTES} from './package.mjs';
const ok=(x,m)=>{if(!x)throw Error(m);};
const metaOK=m=>m&&typeof m.id==='string'&&validBox(m.bbox)&&Number.isSafeInteger(m.bytes)&&m.bytes>0&&typeof m.sha256==='string'&&/^[a-f0-9]{64}$/.test(m.sha256);
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const done=t=>new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=()=>reject(t.error??Error('transaction-aborted'));t.onerror=()=>{};});
async function transact(db,mode,fn){
 const tx=db.transaction(['meta','payload'],mode),completion=done(tx);completion.catch(()=>{});
 try{const r=await fn(tx.objectStore('meta'),tx.objectStore('payload'));await completion;return r;}
 catch(e){try{tx.abort();}catch{}try{await completion;}catch{}throw e;}
}
export async function openCatalog(name,{maxPackBytes=DEFAULT_MAX_PACK_BYTES,maxTotalBytes=256*1024*1024,maxLoadBytes=32*1024*1024}={}){
 ok(typeof name==='string'&&name.startsWith('cyclocoach-map-')&&name.length<160,'invalid-catalog-name');
 for(const v of [maxPackBytes,maxTotalBytes,maxLoadBytes])ok(Number.isSafeInteger(v)&&v>0,'invalid-budget');
 const request=indexedDB.open(name,1);
 request.onupgradeneeded=()=>{request.result.createObjectStore('meta',{keyPath:'id'});request.result.createObjectStore('payload',{keyPath:'id'});};
 const db=await req(request);db.onversionchange=()=>db.close();
 const leases=new Map();
 return {
  close:()=>db.close(),
  list:()=>transact(db,'readonly',async meta=>{const ms=await req(meta.getAll());ok(ms.every(metaOK),'invalid-catalog-metadata');return ms;}),
  async find(box){ok(validBox(box),'invalid-zone-query');return (await this.list()).filter(({bbox:b})=>b[0]<=box[2]&&b[2]>=box[0]&&b[1]<=box[3]&&b[3]>=box[1]);},
  async install(raw,{expectedSha=null}={}){
   const {meta:m}=await verifyPack(raw,{maxBytes:maxPackBytes});
   return transact(db,'readwrite',async(meta,payload)=>{
    const old=await req(meta.get(m.id));
    ok((old?.sha256??null)===expectedSha,'stale-replacement');ok(!leases.has(m.id),'pack-in-use');
    const all=await req(meta.getAll());ok(all.every(metaOK),'invalid-catalog-metadata');
    ok(all.reduce((s,p)=>s+p.bytes,0)-(old?.bytes??0)+m.bytes<=maxTotalBytes,'catalog-quota');
    await req(payload.put({id:m.id,raw}));await req(meta.put(m));return m;
   });
  },
  async remove(id,{expectedSha}={}){
   return transact(db,'readwrite',async(meta,payload)=>{
    const old=await req(meta.get(id));ok(old&&old.sha256===expectedSha,'stale-removal');ok(!leases.has(id),'pack-in-use');
    await req(meta.delete(id));await req(payload.delete(id));
   });
  },
  async acquire(ids){
   ok(Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length,'invalid-pack-selection');
   for(const id of ids)leases.set(id,(leases.get(id)??0)+1);
   let released=false;const release=()=>{if(released)return;released=true;for(const id of ids){const n=leases.get(id)-1;if(n)leases.set(id,n);else leases.delete(id);}};
   try{
    const records=await transact(db,'readonly',async(meta,payload)=>{
     const ms=await Promise.all(ids.map(id=>req(meta.get(id))));ok(ms.every(Boolean),'missing-pack');ok(ms.every(metaOK),'invalid-catalog-metadata');
     ok(ms.reduce((s,m)=>s+m.bytes,0)<=maxLoadBytes,'working-set-limit');
     const ps=await Promise.all(ids.map(id=>req(payload.get(id))));ok(ps.every(Boolean),'missing-payload');return ms.map((m,i)=>({meta:m,raw:ps[i].raw}));
    });
    const bodies=[];
    for(const {meta,raw} of records){const v=await verifyPack(raw,{maxBytes:maxPackBytes});ok(Object.keys(v.meta).every(k=>JSON.stringify(v.meta[k])===JSON.stringify(meta[k])),'catalog-data-mismatch');bodies.push(v.body);}
    return {graph:buildCandidateGraph(bodies),release};
   }catch(e){release();throw e;}
  }
 };
}
