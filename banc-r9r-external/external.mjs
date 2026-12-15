// R9R: external file recovery into a new isolated DB, no active-source fallback.
import {decode,validate} from '../banc-r9o-recovery/restore.mjs';
import {inspectCollection} from '../banc-r9j-collection/reader.mjs';
import {checkedContext} from '../banc-r9l-direct/reader.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB as openLive,inspect as inspectLive} from '../banc-r9k-storage/store.mjs';
import {makeStoredBackup} from '../banc-r9n-backup/backup.mjs';
export const DB_NAME='cyclocoach-r9r-external-recovery-v1',PREFIX=DB_NAME+'-fixture-';
const STORE='recovery',KEY='external',check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fixture=n=>typeof n==='string'&&n.startsWith(PREFIX)&&n.length>PREFIX.length;
const allowed=n=>n===DB_NAME||fixture(n);
export function openDB(name=DB_NAME,{create=false}={}){
 check(allowed(name),'Base interdite');
 return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>{if(create)r.result.createObjectStore(STORE);else{failed=true;r.transaction.abort();no(Error('Récupération externe absente'))}};
 r.onblocked=()=>{failed=true;no(Error('Base occupée'))};r.onerror=()=>no(Error('Ouverture impossible'));r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)};});
}
export function read(db){
 check(allowed(db.name),'Base interdite');
 return new Promise((ok,no)=>{const tx=db.transaction(STORE,'readonly'),s=tx.objectStore(STORE),r=s.get(KEY),c=s.count();tx.oncomplete=()=>{if(c.result!==(r.result===undefined?0:1))no(Error('Inventaire divergent'));else ok(r.result??null)};tx.onabort=()=>no(Error('Lecture annulée'));});
}
export async function recover(db,candidate,{active=()=>true,abortForTest=false}={}){
 check(allowed(db.name)&&(!abortForTest||fixture(db.name))&&active(),'Écriture interdite ou interrompue');
 await validate(candidate,{active});const old=await read(db);
 if(old){await validate(old,{active});check(active()&&same(old.head,candidate.head),'Récupération différente déjà présente');return {committed:false,alreadyRecovered:true};}
 check(active(),'Interruption');
 await new Promise((ok,no)=>{const tx=db.transaction(STORE,'readwrite'),s=tx.objectStore(STORE),c=s.count(),abort=()=>{try{tx.abort()}catch{}},timer=setInterval(()=>{if(!active())abort()},25);
 tx.oncomplete=()=>{clearInterval(timer);ok()};tx.onabort=()=>{clearInterval(timer);no(Error('Transaction refusée ou annulée'))};
 c.onsuccess=()=>{try{if(c.result!==0||!active()){abort();return}const w=s.add(candidate,KEY);w.onsuccess=()=>{if(abortForTest||!active())abort()}}catch{abort()}};
 });return {committed:true,alreadyRecovered:false};
}
export async function importExternal(file,asOf,options={}){
 const active=options.active??(()=>true);
 // Full context is validated from external bytes BEFORE creating a recovery DB.
 const candidate=await decode(file,options),{seed,collection}=await validate(candidate,options);
 const raw=await inspectCollection(seed,collection.files,options),c=checkedContext(raw,collection,asOf);
 check(active(),'Interruption');
 const db=await openDB(undefined,{create:true});let result;try{result=await recover(db,candidate,{active})}finally{db.close()}
 return {...result,head:collection.head,activities:c.summary.context.activities};
}
export async function reviewExternal(asOf,options={}){
 const active=options.active??(()=>true),db=await openDB();let saved;try{saved=await read(db)}finally{db.close()}
 const {seed,collection}=await validate(saved,options),raw=await inspectCollection(seed,collection.files,options),c=checkedContext(raw,collection,asOf);
 const db2=await openDB();let last;try{last=await read(db2)}finally{db2.close()}
 await validate(last,options);check(active()&&same(last.head,collection.head),'Récupération modifiée');
 // Independent verification above; compare against current only afterwards.
 const currentSeed=await readSeed(),live=await openLive();let current;try{current=await inspectLive(live,currentSeed,options)}finally{live.close()}
 check(active()&&same(current.head,collection.head),'Récupération différente des données courantes');
 return {head:collection.head,report:{schema:'R9R-external-review-v1',activities:c.summary.context.activities,independentFITs:collection.files.length,verified:true,reopened:true,sourceStoresNeededForDecode:false,sourceStoresNeededForRecoveryRead:false,currentSourcesMatch:true,activeApplicationModified:false,activationAuthorized:false},display:c.display};
}
export async function makeExport(asOf,options={}){return makeStoredBackup(asOf,options)}
export function dropFixture(name){check(fixture(name),'Suppression réelle interdite');return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('Nettoyage impossible'))})}
