// R15S — non-destructive backup of simulated prospective budget journal.
// SHA-256 verifies content integrity, not origin or clock authenticity.
import {validateJournal,emptyJournal} from '../banc-r15m-journal-budget/journal.mjs';
import {readFixture,readRevision} from '../banc-r15p-journal-transaction/store.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),copy=x=>JSON.parse(JSON.stringify(x));
const guard=n=>ck(typeof n==='string'&&/^cyclocoach-r15p-fixture-[A-Za-z0-9_-]{1,80}$/.test(n),'fixture-database-required');
const LIMIT=1048576,SCHEMA='R15S-budget-backup-v1';
async function hash(payload){const bytes=new TextEncoder().encode(payload);ck(bytes.length<=LIMIT,'backup-too-large');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')}
function prefix(j,n){return validateJournal({schema:j.schema,revision:n,records:j.records.slice(0,n)})}
export function mergeVerified(current,incoming){
 validateJournal(current);validateJournal(incoming);
 const n=Math.min(current.revision,incoming.revision);
 ck(same(prefix(current,n),prefix(incoming,n)),'journal-history-divergent');
 return incoming.revision>current.revision?copy(incoming):current;
}
export async function makeBackup(journal,{active=()=>true}={}){
 ck(active(),'interrupted');validateJournal(journal);
 const payload=JSON.stringify(journal),sha256=await hash(payload);ck(active(),'interrupted');
 return {schema:SCHEMA,simulation:true,containsPrivateBudget:true,payload,sha256};
}
export async function inspectBackup(b,{active=()=>true}={}){
 ck(active()&&b?.schema===SCHEMA&&b.simulation===true&&b.containsPrivateBudget===true&&typeof b.payload==='string'&&b.payload.length<=LIMIT&&typeof b.sha256==='string'&&/^[a-f0-9]{64}$/.test(b.sha256),'invalid-backup');
 const {payload,sha256}=b;ck(await hash(payload)===sha256&&active(),'digest-or-interruption');
 const j=validateJournal(JSON.parse(payload));ck(JSON.stringify(j)===payload,'noncanonical-backup');return j;
}
export async function exportFixture(db,{active=()=>true}={}){
 guard(db.name);ck(active(),'interrupted');
 const j=await readFixture(db);
 for(let n=1;n<=j.revision;n++){ck(active()&&same(await readRevision(db,n),prefix(j,n)),'generation-history-divergent')}
 ck(active()&&same(await readFixture(db),j),'journal-changed-during-export');
 return makeBackup(j,{active});
}
export async function restoreFixture(db,b,{expectedRevision,active=()=>true}={}){
 guard(db.name);ck(Number.isSafeInteger(expectedRevision)&&expectedRevision>=0,'invalid-revision');
 const incoming=await inspectBackup(b,{active}),current=await readFixture(db);
 ck(current.revision===expectedRevision&&active(),'stale-revision-or-interruption');
 const next=mergeVerified(current,incoming);
 const generations=[];
 // Prepare and verify every prefix outside the write transaction.
 for(let n=1;n<=next.revision;n++){
  ck(active(),'interrupted');const p=prefix(next,n),payload=JSON.stringify(p),sha256=await hash(payload);
  if(n<=current.revision)ck(same(await readRevision(db,n),p),'existing-generation-divergent');
  generations.push({schema:'R15P-generation-v1',revision:n,payload,sha256});
 }
 const expectedHead=current.revision?{schema:'R15P-head-v1',revision:current.revision,sha256:generations[current.revision-1].sha256}:null;
 ck(active(),'interrupted');
 await new Promise((ok,no)=>{
  const tx=db.transaction('journal','readwrite'),st=tx.objectStore('journal'),r=st.get('head');
  tx.oncomplete=()=>ok();tx.onabort=tx.onerror=()=>no(Error('restore-aborted'));
  r.onsuccess=()=>{try{
   ck(active()&&same(r.result??null,expectedHead),'stale-head');
   const count=st.count();
   count.onsuccess=()=>{try{
    ck(active()&&count.result===(current.revision?current.revision+1:0),'count-divergent');
    let index=0;
    const verifyNext=()=>{try{
     ck(active(),'interrupted');
     if(index<current.revision){const g=st.get('gen:'+(index+1));g.onsuccess=()=>{try{ck(same(g.result,generations[index]),'generation-divergent');index++;verifyNext()}catch{tx.abort()}};return}
     if(next.revision>current.revision){
      for(const gen of generations.slice(current.revision))st.add(gen,'gen:'+gen.revision);
      st.put({schema:'R15P-head-v1',revision:next.revision,sha256:generations.at(-1).sha256},'head');
     }
    }catch{tx.abort()}};
    verifyNext();
   }catch{tx.abort()}};
  }catch{tx.abort()}};
 });
 for(let n=1;n<=next.revision;n++)ck(same(await readRevision(db,n),prefix(next,n)),'readback-divergent');
 return {revision:next.revision,restoredGenerations:next.revision-current.revision,readbackVerified:true,simulation:true,realDatabaseModified:false};
}
export function publicSummary(r){return {schema:SCHEMA,revision:r.revision,restoredGenerations:r.restoredGenerations,readbackVerified:r.readbackVerified,simulation:true,privatePayloadExported:false,sourceAuthenticityProven:false,realDatabaseModified:false}}
