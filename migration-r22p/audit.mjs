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
async function read(key,fn){
 const [name,stores]=names[key];let db;
 try{db=await new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>{failed=true;r.transaction.abort();no(Error('ABSENT'))};r.onblocked=()=>{failed=true;no(Error('DB'))};r.onerror=()=>no(Error('DB'));r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)}});
 check(db.objectStoreNames.length===stores.length&&stores.every(n=>db.objectStoreNames.contains(n)));
 return await fn(db);
 }finally{db?.close()}
}
function req(db,stores,fn){return new Promise((ok,no)=>{const t=db.transaction(stores,'readonly'),rs=fn(t);t.oncomplete=()=>ok(rs.map(r=>r.result));t.onabort=()=>no(Error('DB'))})}
async function live(active){
 const seed=await read('seed',async db=>{const [r,n]=await req(db,['archive'],t=>[t.objectStore('archive').get('candidate'),t.objectStore('archive').count()]);check(r&&n===1);return r});await verify(seed,{active});
 const [keys,values]=await read('live',db=>req(db,['fits'],t=>[t.objectStore('fits').getAllKeys(undefined,10002),t.objectStore('fits').getAll(undefined,10002)]));
 const n=keys.length-1;check(n>=1&&n<=10000&&keys[n]==='head'&&keys.slice(0,n).every((x,i)=>x===i+1));const files=values.slice(0,n),head=values[n],catalog=await buildCatalog(seed,files,{active});requireCollection(seed,{head,files,catalog});
 return {seed,head,catalog,files};
}
const interval=k=>{try{const a=JSON.parse(k);if(!Array.isArray(a)||a.length!==7||!Number.isSafeInteger(a[0])||a[0]<0||!Number.isSafeInteger(a[1])||a[1]<=0)return null;return [a[0]*1000,a[0]*1000+a[1]]}catch{return null}};
const overlaps=(x,y)=>x[0]<y[1]&&y[0]<x[1];
export function evidenceMatch(a,b){
 return !!a?.reviewKey&&a.reviewKey===b?.reviewKey&&a.kind===b.kind&&a.records===b.records&&hex(a.evidence)&&a.evidence===b.evidence&&((a.key!==null&&b.key!==null)||(a.key===null&&b.key===null&&a.kind==='indoor'));
}
export function classify(rows,activities,refs){
 const out={alternate:0,overlap:0,new:0,unqualified:0};
 for(const r of rows){
  const ri=interval(r.description?.reviewKey);if(!ri){out.unqualified++;continue}
  const matching=activities.filter(a=>a.reviewKey===r.description.reviewKey);
  if(matching.length===1&&[matching[0].primary,matching[0].alternate].filter(Boolean).some(x=>evidenceMatch(r.description,refs.get(x.id)))){out.alternate++;continue}
  if(activities.some(a=>{const i=interval(a.reviewKey);check(i,'CATALOGUE');return overlaps(ri,i)})||rows.some(s=>s!==r&&interval(s.description?.reviewKey)&&overlaps(ri,interval(s.description.reviewKey)))){out.overlap++;continue}
  out.new++;
 }
 return out;
}
export function sizeBand(bytes){check(Number.isSafeInteger(bytes)&&bytes>=0);return bytes===0?'0':bytes<=8*1024**2?'1':bytes<=32*1024**2?'2':bytes<=64*1024**2?'3':bytes<=128*1024**2?'4':'5'}
const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length;
async function readCandidate(known,active){
 return read('candidate',async db=>{
  const [keys,settings]=await req(db,['rides','settings'],t=>[t.objectStore('rides').getAllKeys(undefined,4001),t.objectStore('settings').getAll(undefined,100)]);
  check(keys.length>0&&keys.length<=4000&&keys.every(hex)&&new Set(keys).size===keys.length&&settings.length<100&&settings.every(x=>typeof x?.id==='string')&&new Set(settings.map(x=>x.id)).size===settings.length);
  const rows=[];let exact=0,fitBytes=0,metadataBytes=bytes(settings);
  for(const id of keys){check(active(),'INTERRUPTED');const [r]=await req(db,['rides'],t=>[t.objectStore('rides').get(id)]);check(r?.id===id&&r.buffer instanceof ArrayBuffer&&r.buffer.byteLength>0&&r.buffer.byteLength<=32*1024**2&&await hash(r.buffer)===id,'FIT-HASH');
   metadataBytes+=bytes({id,report:r.report??null});
   if(known.has(id)){exact++;continue}
   fitBytes+=r.buffer.byteLength;let d=null;try{d=await describe(new Uint8Array(r.buffer),{active});check(d.id===id)}catch{check(active(),'INTERRUPTED');d=null}
   rows.push({id,description:d});
  }
  const [again,s2]=await req(db,['rides','settings'],t=>[t.objectStore('rides').getAllKeys(undefined,4001),t.objectStore('settings').getAll(undefined,100)]);check(same(keys,again)&&same(settings,s2),'CHANGED');
  return {rows,exact,fitBytes,metadataBytes};
 });
}
async function referenceDescriptions(l,rows,active){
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
export async function audit(progress=()=>{},active=()=>true){
 progress('SOURCE');const l=await live(active),known=new Set(l.catalog.manifest.activities.flatMap(a=>[a.primary.id,...(a.alternate?[a.alternate.id]:[])]));
 progress('CANDIDATE');const c=await readCandidate(known,active);
 progress('PREUVES');const refs=await referenceDescriptions(l,c.rows,active),r=classify(c.rows,l.catalog.manifest.activities,refs);
 check(Object.values(r).reduce((a,b)=>a+b,0)===c.rows.length);
 progress('RECHECK');const last=await live(active);check(same(l.head,last.head)&&same(l.catalog.source,last.catalog.source),'CHANGED');
 return {...r,exact:c.exact,fit:sizeBand(c.fitBytes),meta:sizeBand(c.metadataBytes)};
}
export function line(r){return 'R22P · EXACT-'+r.exact+' · ALT-'+r.alternate+' · CHEV-'+r.overlap+' · NOUV-'+r.new+' · NONQUAL-'+r.unqualified+' · FIT-'+r.fit+' · META-'+r.meta+' · NON-ACTIVE'}
