// R9O: decoded originals recovered atomically into a separate database.
import {readBackup,makeBackup,makeStoredBackup} from '../banc-r9n-backup/backup.mjs';
import {verify} from '../banc-r8f2-stockage/storage.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {inspectCollection} from '../banc-r9j-collection/reader.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {requireCollection,checkedContext} from '../banc-r9l-direct/reader.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB as openLive,inspect as inspectLive} from '../banc-r9k-storage/store.mjs';
export const DB_NAME='cyclocoach-r9o-recovery-isolated-v1',PREFIX=DB_NAME+'-fixture-';
const STORE='recovery',KEY='candidate',check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fixture=n=>typeof n==='string'&&n.startsWith(PREFIX)&&n.length>PREFIX.length;
const allowed=n=>n===DB_NAME||fixture(n);
export function openDB(name=DB_NAME,{create=false}={}){
 check(allowed(name),'Base interdite');
 return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>{if(create)r.result.createObjectStore(STORE);else{failed=true;r.transaction.abort();no(Error('Récupération absente'))}};
 r.onblocked=()=>{failed=true;no(Error('Base occupée'))};r.onerror=()=>no(Error('Ouverture impossible'));r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)};});
}
export function read(db){
 check(allowed(db.name),'Base interdite');
 return new Promise((ok,no)=>{const tx=db.transaction(STORE,'readonly'),s=tx.objectStore(STORE),r=s.get(KEY),c=s.count();tx.oncomplete=()=>{if(c.result!==(r.result===undefined?0:1))no(Error('Inventaire de récupération divergent'));else ok(r.result??null)};tx.onabort=()=>no(Error('Lecture annulée'));});
}
export async function decode(blob,options={}){
 const {seed,collection}=await readBackup(blob,options);
 return {schema:'R9O-recovered-v1',seed,head:collection.head,files:collection.files};
}
export async function validate(candidate,{active=()=>true}={}){
 check(candidate?.schema==='R9O-recovered-v1'&&active(),'Récupération absente ou interrompue');
 const {seed,files,head}=candidate;await verify(seed,{active});
 const catalog=await buildCatalog(seed,files,{active});check(active(),'Interruption');
 const collection=requireCollection(seed,{head,files,catalog});
 return {seed,collection};
}
export async function recover(db,blob,{active=()=>true,abortForTest=false}={}){
 check(allowed(db.name)&&(!abortForTest||fixture(db.name))&&active(),'Écriture interdite ou interrompue');
 const candidate=await decode(blob,{active});const old=await read(db);
 if(old){await validate(old,{active});check(same(old.head,candidate.head)&&active(),'Une récupération différente existe déjà : aucun écrasement');return {committed:false,alreadyRecovered:true};}
 await validate(candidate,{active});check(active(),'Interruption');
 await new Promise((ok,no)=>{const tx=db.transaction(STORE,'readwrite'),s=tx.objectStore(STORE),c=s.count(),abort=()=>{try{tx.abort()}catch{}},timer=setInterval(()=>{if(!active())abort()},25);
 tx.oncomplete=()=>{clearInterval(timer);ok()};tx.onabort=()=>{clearInterval(timer);no(Error('Transaction refusée ou annulée'))};
 c.onsuccess=()=>{try{if(c.result!==0||!active()){abort();return}const w=s.add(candidate,KEY);w.onsuccess=()=>{if(abortForTest||!active())abort()}}catch{abort()}};
 });return {committed:true,alreadyRecovered:false};
}
export async function reviewRecovered(asOf,options={}){
 const active=options.active??(()=>true),db=await openDB();let saved;try{saved=await read(db)}finally{db.close()}
 const {seed,collection:s}=await validate(saved,{active});
 const raw=await inspectCollection(seed,s.files,options),c=checkedContext(raw,s,asOf);
 const db2=await openDB();let last;try{last=await read(db2)}finally{db2.close()}
 await validate(last,{active});check(active()&&same(last.head,s.head),'Récupération modifiée pendant lecture');
 return {report:{schema:'R9O-recovery-review-v1',activities:c.summary.context.activities,independentFITs:s.files.length,reopened:true,verified:true,decodedOriginalsPersisted:true,contextRecalculated:true,isolated:true,sourceStoresNeededForRecovery:false,activeApplicationModified:false,activationAuthorized:false,coach:c.summary},display:c.display,head:s.head};
}
export async function recoverCurrent(asOf,options={}){
 const active=options.active??(()=>true),backup=await makeStoredBackup(asOf,options);
 const db=await openDB(undefined,{create:true});let result;try{result=await recover(db,backup.blob,{active})}finally{db.close()}
 // Commit is durable even if verification is subsequently interrupted.
 return result;
}
export async function verifyAgainstCurrent(asOf,options={}){
 const active=options.active??(()=>true),r=await reviewRecovered(asOf,options);
 const seed=await readSeed(),db=await openLive();let live;try{live=await inspectLive(db,seed,{active})}finally{db.close()}
 check(active()&&same(live.head,r.head),'Récupération différente de la collection courante');
 return {report:{...r.report,currentSourcesMatch:true,realStoresModified:false},display:r.display};
}
export function dropFixture(name){check(fixture(name),'Suppression réelle interdite');return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('Nettoyage impossible'))})}
