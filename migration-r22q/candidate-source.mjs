import {verify,hash} from '../banc-r8f2-stockage/storage.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {requireCollection} from '../banc-r9l-direct/reader.mjs';
import {describe} from '../banc-r8c2-preuves/sources.mjs';
import {directory,extract} from '../banc-r8b-sources/zip.mjs';
import {canonical} from '../migration-r22k/proof.mjs';
const names={
 seed:['cyclocoach-r8f-archives-isolated-v1',['archive']],
 live:['cyclocoach-r9k-independent-fits-v1',['fits']],
 candidate:['CycloCoach-H5-D810-CANDIDATE',['rides','settings']]
};
const check=(x,m='REVIEW')=>{if(!x)throw Error(m)},same=(a,b)=>canonical(a)===canonical(b),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export async function read(key,fn){
 const [name,stores]=names[key];let db;
 try{db=await new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>{failed=true;r.transaction.abort();no(Error('ABSENT'))};r.onblocked=()=>{failed=true;no(Error('DB'))};r.onerror=()=>no(Error('DB'));r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)}});
 check(db.objectStoreNames.length===stores.length&&stores.every(n=>db.objectStoreNames.contains(n)));
 return await fn(db);
 }finally{db?.close()}
}
export function req(db,stores,fn){return new Promise((ok,no)=>{const t=db.transaction(stores,'readonly'),rs=fn(t);t.oncomplete=()=>ok(rs.map(r=>r.result));t.onabort=()=>no(Error('DB'))})}
export async function live(active){
 const seed=await read('seed',async db=>{const [r,n]=await req(db,['archive'],t=>[t.objectStore('archive').get('candidate'),t.objectStore('archive').count()]);check(r&&n===1);return r});await verify(seed,{active});
 const [keys,values]=await read('live',db=>req(db,['fits'],t=>[t.objectStore('fits').getAllKeys(undefined,10002),t.objectStore('fits').getAll(undefined,10002)]));
 const n=keys.length-1;check(n>=1&&n<=10000&&keys[n]==='head'&&keys.slice(0,n).every((x,i)=>x===i+1));const files=values.slice(0,n),head=values[n],catalog=await buildCatalog(seed,files,{active});requireCollection(seed,{head,files,catalog});
 return {seed,head,catalog,files};
}
export async function referenceDescriptions(l,rows,active){
 const keys=new Set(rows.map(r=>r.description?.reviewKey).filter(Boolean)),wanted=new Set();
 for(const a of l.catalog.manifest.activities)if(keys.has(a.reviewKey))for(const r of [a.primary,a.alternate])if(r)wanted.add(r.id);
 const found=new Map();
 async function add(b,id){
  check(active(),'INTERRUPTED');if(!wanted.has(id)||found.has(id))return;const d=await describe(b,{active});check(d.id===id,'REFERENCE');found.set(id,d);
 }
 if(wanted.size){
  const doc=JSON.parse(await l.seed.json.text());
  for(const r of doc.rides)if(wanted.has(r.id)){const b=Uint8Array.from(r.fit.match(/../g),h=>parseInt(h,16));await add(b,r.id)}
  for(let i=0;i<l.files.length;i++)if(wanted.has(l.catalog.rows[i].id))await add(new Uint8Array(await l.files[i].arrayBuffer()),l.catalog.rows[i].id);
  if(found.size<wanted.size){const raw=await l.seed.zip.arrayBuffer();for(const e of directory(raw)){
   check(active(),'INTERRUPTED');if(e.directory||!e.name.toLowerCase().endsWith('.fit'))continue;
   const b=await extract(raw,e,{active}),id=await hash(b);if(wanted.has(id))await add(b,id);if(found.size===wanted.size)break;
  }}
  check(found.size===wanted.size,'REFERENCE');
 }
 return found;
}
export function evidenceMatch(a,b){
 return !!a?.reviewKey&&a.reviewKey===b?.reviewKey&&a.kind===b.kind&&a.records===b.records&&hex(a.evidence)&&a.evidence===b.evidence&&((a.key!==null&&b.key!==null)||(a.key===null&&b.key===null&&a.kind==='indoor'));
}
