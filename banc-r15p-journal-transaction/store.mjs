// R15P — transactional append-only journal, restricted to isolated fixture databases.
// Digests detect corruption, not authenticity. No real data or active app migration.
import {emptyJournal,appendScenario,validateJournal} from '../banc-r15m-journal-budget/journal.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const guard=n=>ck(typeof n==='string'&&/^cyclocoach-r15p-fixture-[A-Za-z0-9_-]{1,80}$/.test(n),'fixture-database-required');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
async function digest(payload){const bytes=new TextEncoder().encode(payload);ck(bytes.length<=1048576,'journal-too-large');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')}
function headValid(h){ck(h?.schema==='R15P-head-v1'&&Number.isSafeInteger(h.revision)&&h.revision>=1&&h.revision<=366&&hex(h.sha256),'invalid-head');return h}
export function openFixture(name){guard(name);return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>r.result.createObjectStore('journal');r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();if(failed)db.close();else ok(db)};r.onerror=()=>no(Error('open-failed'));r.onblocked=()=>{failed=true;no(Error('database-blocked'))}})}
export function dropFixture(name){guard(name);return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('delete-refused'))})}
function readRaw(db){
 guard(db.name);
 return new Promise((ok,no)=>{const tx=db.transaction('journal','readonly'),st=tx.objectStore('journal'),r=st.get('head'),count=st.count();let head=null,gen=null;
 r.onsuccess=()=>{try{if(r.result!==undefined){head=headValid(r.result);const g=st.get('gen:'+head.revision);g.onsuccess=()=>{gen=g.result}}}catch{tx.abort()}};
 tx.oncomplete=()=>{try{ck(count.result===(head?head.revision+1:0),'generation-count-divergent');ck(!head||gen!==undefined&&gen!==null,'head-generation-missing');ok({head,gen})}catch(e){no(e)}};
 tx.onabort=tx.onerror=()=>no(Error('read-aborted'));
 });
}
async function decode(gen,revision,expectedDigest){
 ck(gen?.schema==='R15P-generation-v1'&&gen.revision===revision&&typeof gen.payload==='string'&&gen.payload.length<=1048576&&hex(gen.sha256)&&(!expectedDigest||gen.sha256===expectedDigest),'invalid-generation');
 const {payload,sha256}=gen;ck(await digest(payload)===sha256,'digest-divergent');
 const j=validateJournal(JSON.parse(payload));ck(j.revision===revision&&JSON.stringify(j)===payload,'payload-divergent');return j;
}
export async function readFixture(db){
 const raw=await readRaw(db);
 return raw.head?decode(raw.gen,raw.head.revision,raw.head.sha256):emptyJournal();
}
export async function readRevision(db,revision){
 guard(db.name);ck(Number.isSafeInteger(revision)&&revision>=1&&revision<=366,'invalid-revision');
 const gen=await new Promise((ok,no)=>{const tx=db.transaction('journal','readonly'),r=tx.objectStore('journal').get('gen:'+revision);tx.oncomplete=()=>ok(r.result);tx.onabort=tx.onerror=()=>no(Error('revision-read-failed'))});
 return decode(gen,revision);
}
export async function saveFixture(db,command,{active=()=>true}={}){
 guard(db.name);ck(active(),'interrupted');const cmd=JSON.parse(JSON.stringify(command));
 const raw=await readRaw(db),old=raw.head?await decode(raw.gen,raw.head.revision,raw.head.sha256):emptyJournal();
 ck(active()&&cmd.expectedRevision===old.revision,'stale-or-interrupted');
 const next=appendScenario({...cmd,journal:old}),payload=JSON.stringify(next),sha256=await digest(payload),revision=next.revision;
 ck(active(),'interrupted');
 const head={schema:'R15P-head-v1',revision,sha256},gen={schema:'R15P-generation-v1',revision,payload,sha256};
 await new Promise((ok,no)=>{const tx=db.transaction('journal','readwrite'),st=tx.objectStore('journal'),r=st.get('head');tx.oncomplete=()=>ok();tx.onabort=tx.onerror=()=>no(Error('write-aborted'));
 r.onsuccess=()=>{try{
  ck(active()&&same(r.result??null,raw.head),'stale-or-interrupted');
  const g=raw.head?st.get('gen:'+raw.head.revision):null;
  const commit=()=>{try{ck(active()&&(!g||same(g.result,raw.gen)),'prior-generation-divergent');st.add(gen,'gen:'+revision);st.put(head,'head')}catch{tx.abort()}};
  if(g)g.onsuccess=commit;else commit();
 }catch{tx.abort()}};
 });
 // A later concurrent append is allowed. Confirm the exact committed generation.
 const verified=await readRevision(db,revision);ck(same(verified,next),'readback-divergent');
 return {journal:verified,revision,transactionCommitted:true,readbackVerified:true,simulation:true,realDatabaseModified:false};
}
export function publicSummary(r){return {schema:'R15P-write-summary-v1',revision:r.revision,transactionCommitted:r.transactionCommitted,readbackVerified:r.readbackVerified,simulation:true,privateValuesExported:false,sourceAuthenticityProven:false,realDatabaseModified:false}}
