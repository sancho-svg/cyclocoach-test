// R22M: compare verified historic recovery generations to the live R9K collection.
// Only exact historical database names; no creation, writes, or arbitrary data access.
import {verify} from '../banc-r8f2-stockage/storage.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {requireCollection} from '../banc-r9l-direct/reader.mjs';
import {auditAppend} from '../banc-r9g-context/reader.mjs';
import {inspectJournal} from '../banc-r9i-journal/store.mjs';
import * as recovery from '../banc-r9o-recovery/restore.mjs';
import * as generations from '../banc-r9p-generations/generations.mjs';
const names=Object.freeze({
 seed:['cyclocoach-r8f-archives-isolated-v1','archive'],
 live:['cyclocoach-r9k-independent-fits-v1','fits'],
 first:['cyclocoach-r9f-generation-isolated-v1','generations'],
 journal:['cyclocoach-r9i-history-journal-v1','journal'],
 recovery:['cyclocoach-r9o-recovery-isolated-v1','recovery'],
 generations:['cyclocoach-r9p-generations-v1','snapshots']
});
const check=(x,m='REVIEW')=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function read(key,fn){
 const [name,store]=names[key];let db;
 try{db=await new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;
 r.onupgradeneeded=()=>{failed=true;r.transaction.abort();no(Error('ABSENT'))};
 r.onblocked=()=>{failed=true;no(Error('DB'))};r.onerror=()=>no(Error('DB'));r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)}});
 check(db.objectStoreNames.length===1&&db.objectStoreNames[0]===store);
 return await fn(db,store);
 }finally{db?.close()}
}
function requests(db,store,fn){return new Promise((ok,no)=>{const t=db.transaction(store,'readonly'),rs=fn(t.objectStore(store));t.oncomplete=()=>ok(rs.map(r=>r.result));t.onabort=()=>no(Error('DB'))})}
async function only(db,store,key){const [v,n]=await requests(db,store,s=>[s.get(key),s.count()]);check(n===(v===undefined?0:1));return v??null}
const readSeed=()=>read('seed',(db,s)=>only(db,s,'candidate'));
const readLive=()=>read('live',async(db,s)=>{const [k,v]=await requests(db,s,z=>[z.getAllKeys(undefined,10002),z.getAll(undefined,10002)]),n=k.length-1;check(n>=1&&n<=10000&&k[n]==='head'&&k.slice(0,n).every((x,i)=>x===i+1));return {head:v[n],files:v.slice(0,n)}});
export function covered(manifest,reference){
 const ids=m=>new Set(m.activities.flatMap(a=>[a.primary.id,...(a.alternate?[a.alternate.id]:[])]));
 const a=ids(manifest),b=ids(reference);return [...a].every(x=>b.has(x));
}
function relation(seed,other,catalog,reference){
 if(!same(sourceIdentity(seed),sourceIdentity(other)))return 'D';
 return covered(catalog.manifest,reference.manifest)?'C':'D';
}
export async function audit(progress=()=>{}){
 progress('SOURCE');const seed=await readSeed();check(seed);await verify(seed);
 const live=await readLive(),catalog=await buildCatalog(seed,live.files);requireCollection(seed,{...live,catalog});
 let firstSource=null;
 async function phase(key,fn){progress(key.toUpperCase());try{return await fn()}catch(e){return e?.message==='ABSENT'?'E':'R'}}
 const f=await phase('first',async()=>{const g=await read('first',(db,s)=>only(db,s,'generation-1'));if(!g)return 'E';await auditAppend(seed,g);firstSource=sourceIdentity(g.candidate);return covered(JSON.parse(g.candidate.index),catalog.manifest)?'C':'D'});
 const j=await phase('journal',async()=>{const r=await read('journal',(db)=>inspectJournal(db,seed));if(!r.sequence)return 'E';if(firstSource&&!same(r.deltas[0].expected,firstSource))return 'D';return covered(JSON.parse(r.candidate.index),catalog.manifest)?'C':'D'});
 const o=await phase('recovery',async()=>{const raw=await read('recovery',db=>recovery.read(db));if(!raw)return 'E';const v=await recovery.validate(raw);return relation(seed,v.seed,v.collection.catalog,catalog)});
 const p=await phase('generations',async()=>{const raw=await read('generations',db=>generations.read(db));if(!raw)return 'E';const v=await generations.validate(raw);return relation(seed,v.seed,v.catalog,catalog)});
 progress('RECHECK');const s2=await readSeed(),l2=await readLive();await verify(s2);check(same(sourceIdentity(seed),sourceIdentity(s2))&&same(live.head,l2.head),'CHANGED');
 const c2=await buildCatalog(s2,l2.files);requireCollection(s2,{...l2,catalog:c2});check(same(catalog.source,c2.source),'CHANGED');
 return {states:f+j+o+p,activationAuthorized:false};
}
