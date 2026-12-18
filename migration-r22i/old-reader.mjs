// Runs on old origin only. All transactions readonly and upgrades aborted.
import {verify,hash} from '../banc-r8f2-stockage/storage.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {catalogueProof,compareRoot,canonical} from './proof.mjs';
const names=new Set(['cyclocoach-r8f-archives-isolated-v1','cyclocoach-r9k-independent-fits-v1','CycloCoach']);
const check=(v,m='SOURCE')=>{if(!v)throw Error(m)};
async function open(name){check(names.has(name));return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>{failed=true;r.transaction.abort();no(Error('ABSENT'))};r.onblocked=()=>{failed=true;no(Error('BLOCKED'))};r.onerror=()=>no(Error('SOURCE'));r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)}})}
async function read(name,stores,act){
 const db=await open(name);
 try{check(db.objectStoreNames.length===stores.length&&stores.every(n=>db.objectStoreNames.contains(n)));
  return await new Promise((ok,no)=>{const t=db.transaction(stores,'readonly'),rs=act(t);t.oncomplete=()=>ok(rs.map(r=>r.result));t.onabort=()=>no(Error('SOURCE'))})
 }finally{db.close()}
}
const seedRead=async()=>{const [r,c]=await read('cyclocoach-r8f-archives-isolated-v1',['archive'],t=>{const s=t.objectStore('archive');return [s.get('candidate'),s.count()]});check(r&&c===1);return r};
const fitsRead=async()=>{const [keys,values]=await read('cyclocoach-r9k-independent-fits-v1',['fits'],t=>{const s=t.objectStore('fits');return [s.getAllKeys(undefined,10002),s.getAll(undefined,10002)]});const n=keys.length-1;check(n>=1&&n<=10000&&keys[n]==='head'&&keys.slice(0,n).every((x,i)=>x===i+1));return {head:values[n],files:values.slice(0,n)}};
const rootIndex=async()=>{const [ids,settings]=await read('CycloCoach',['rides','settings'],t=>[t.objectStore('rides').getAllKeys(undefined,4001),t.objectStore('settings').getAll(undefined,100)]);check(ids.length<=4000&&settings.length<100,'ROOT');return {ids,settings}};
async function rootAudit(seed,progress){
 const doc=JSON.parse(await seed.json.text());check(doc.format==='CycloCoach'&&doc.version===1&&Array.isArray(doc.rides)&&Array.isArray(doc.settings)&&doc.rides.length<=4000,'ROOT');
 const before=await rootIndex(),rides=[];
 for(let i=0;i<before.ids.length;i++){
  const id=before.ids[i],[r]=await read('CycloCoach',['rides','settings'],t=>[t.objectStore('rides').get(id)]);
  check(r?.id===id&&r.buffer instanceof ArrayBuffer&&r.buffer.byteLength>0&&r.buffer.byteLength<=16*1024*1024,'ROOT');
  check(await hash(r.buffer)===id,'ROOT-INTEGRITE');rides.push({id,report:r.report??null});if(i===0||i+1===before.ids.length||i%10===0)progress('root',i+1,before.ids.length);
 }
 const after=await rootIndex();check(canonical(before)===canonical(after),'ROOT-CHANGED');
 return compareRoot(doc,{rides,settings:before.settings});
}
export async function auditOld(progress=()=>{}){
 const seed=await seedRead();await verify(seed);const live=await fitsRead(),catalog=await buildCatalog(seed,live.files,{progress:(n,total)=>progress('catalog',n,total)});
 const head={schema:'R9K-head-v1',base:[...sourceIdentity(seed)],catalog:[...catalog.source],count:live.files.length};
 check(canonical(head)===canonical(live.head),'SOURCE-HEAD');
 let root='REVIEW';try{root=await rootAudit(seed,progress)}catch(e){if(e.message==='ROOT-INTEGRITE'||e.message==='ROOT-CHANGED')root=e.message}
 const afterSeed=await seedRead(),after=await fitsRead();await verify(afterSeed);check(canonical(sourceIdentity(seed))===canonical(sourceIdentity(afterSeed))&&canonical(head)===canonical(after.head),'SOURCE-CHANGED');
 return {proof:await catalogueProof(catalog),root};
}
