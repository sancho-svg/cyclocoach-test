// R15G — private backup of provisional calendar generations, simulation only.
// SHA-256 checks byte integrity, NOT source authenticity. Never overwrite divergent history.
import {validateRegister,emptyRegister} from '../banc-r15f-generations-calendrier/store.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),copy=x=>JSON.parse(JSON.stringify(x));
const SCHEMA='R15G-calendar-backup-v1',LIMIT=16*1024*1024;
const validDb=n=>ck(typeof n==='string'&&/^cyclocoach-r15f-fixture-[A-Za-z0-9_-]{1,80}$/.test(n),'fixture-database-required');
export async function makeBackup(register,{active=()=>true}={}){
 ck(active(),'interrupted');validateRegister(register);
 const payload=JSON.stringify(register),bytes=new TextEncoder().encode(payload);
 ck(bytes.length<=LIMIT,'backup-too-large');
 const sha256=await hash(bytes);ck(active(),'interrupted');
 return {schema:SCHEMA,simulation:true,payload,sha256,containsPrivateCalendar:true};
}
export async function inspectBackup(backup,{active=()=>true}={}){
 ck(backup?.schema===SCHEMA&&backup.simulation===true&&backup.containsPrivateCalendar===true&&typeof backup.payload==='string'&&backup.payload.length>0&&backup.payload.length<=LIMIT&&typeof backup.sha256==='string'&&/^[a-f0-9]{64}$/.test(backup.sha256),'invalid-backup');
 // Snapshot the exact payload before awaiting the hash.
 const {payload,sha256}=backup,bytes=new TextEncoder().encode(payload);
 ck(bytes.length<=LIMIT&&active(),'size-or-interruption');
 ck(await hash(bytes)===sha256&&active(),'digest-mismatch-or-interruption');
 const candidate=validateRegister(JSON.parse(payload));
 ck(JSON.stringify(candidate)===payload,'noncanonical-backup');
 return candidate;
}
export function mergeVerified(current,candidate,{allowEmptyInitialization=false}={}){
 validateRegister(current);validateRegister(candidate);
 ck(typeof allowEmptyInitialization==='boolean','invalid-initialization-option');
 const pristine=current.revision===0&&same(current.initialLedger,emptyRegister().initialLedger);
 if(!same(current.initialLedger,candidate.initialLedger)){
  ck(pristine&&allowEmptyInitialization,'initial-history-divergent');
 }
 const n=Math.min(current.revision,candidate.revision);
 for(let i=0;i<n;i++)ck(same(current.generations[i],candidate.generations[i]),'history-divergent');
 // Older backups never roll the local state back.
 return candidate.revision>current.revision||pristine&&allowEmptyInitialization&&!same(current.initialLedger,candidate.initialLedger)?copy(candidate):current;
}
export async function restoreFixture(db,backup,{expectedRevision,allowEmptyInitialization=false,active=()=>true}={}){
 validDb(db.name);ck(Number.isSafeInteger(expectedRevision)&&expectedRevision>=0,'invalid-revision');
 const incoming=await inspectBackup(backup,{active});ck(active(),'interrupted');
 return new Promise((ok,no)=>{const tx=db.transaction('calendar','readwrite'),st=tx.objectStore('calendar'),r=st.get('head');let result;
 tx.oncomplete=()=>ok(result);tx.onabort=tx.onerror=()=>no(Error('restore-aborted'));
 r.onsuccess=()=>{try{ck(active(),'interrupted');const old=validateRegister(r.result??emptyRegister());ck(old.revision===expectedRevision,'stale-revision');result=mergeVerified(old,incoming,{allowEmptyInitialization:allowEmptyInitialization&&r.result===undefined});ck(active(),'interrupted');if(result!==old)st.put(result,'head');}catch{try{tx.abort()}catch{}}};
 });
}
export function publicSummary(register){validateRegister(register);return {schema:SCHEMA,generations:register.revision,simulation:true,privatePayloadExported:false,sourceAuthenticityProven:false,realDatabaseModified:false}}
