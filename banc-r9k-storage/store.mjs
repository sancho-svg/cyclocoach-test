// R9K: independent FIT originals, atomic append and immutable source binding.
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {compareCollection} from '../banc-r9j-collection/bridge.mjs';
import {sources,openJournal,inspectJournal} from '../banc-r9i-journal/store.mjs';
import {validateGeneration} from '../banc-r9f-generation/store.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
export const DB_NAME='cyclocoach-r9k-independent-fits-v1',PREFIX=DB_NAME+'-fixture-';
const STORE='fits',MAX=10000,check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fixture=n=>typeof n==='string'&&n.startsWith(PREFIX)&&n.length>PREFIX.length;
const allowed=n=>n===DB_NAME||fixture(n);
export function openDB(name=DB_NAME,{create=false}={}){
 check(allowed(name),'Base interdite');
 return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;
 r.onupgradeneeded=()=>{if(create)r.result.createObjectStore(STORE);else{failed=true;r.transaction.abort();no(Error('Collection absente'))}};
 r.onblocked=()=>{failed=true;no(Error('Base occupée'))};r.onerror=()=>no(Error('Ouverture impossible'));
 r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)};});
}
export function snapshot(db){
 check(allowed(db.name),'Base interdite');
 return new Promise((ok,no)=>{const tx=db.transaction(STORE,'readonly'),s=tx.objectStore(STORE),keys=s.getAllKeys(undefined,MAX+2),values=s.getAll(undefined,MAX+2);
 tx.oncomplete=()=>{try{const k=keys.result,v=values.result;if(!k.length){ok({head:null,files:[]});return}const n=k.length-1;check(n>=1&&n<=MAX&&k[n]==='head'&&k.slice(0,n).every((x,i)=>x===i+1),'Clés de collection invalides');ok({head:v[n],files:v.slice(0,n)})}catch(e){no(e)}};tx.onabort=()=>no(Error('Lecture annulée'));});
}
function head(seed,catalog,n){return {schema:'R9K-head-v1',base:[...sourceIdentity(seed)],catalog:[...catalog.source],count:n}}
export async function inspect(db,seed,options={}){
 const active=options.active??(()=>true),s=await snapshot(db),catalog=await buildCatalog(seed,s.files,options);
 check(active(),'Interruption');check(s.files.length?same(s.head,head(seed,catalog,s.files.length)):s.head===null,'Pointeur ou source divergente');return {...s,catalog};
}
export async function append(db,seed,files,{active=()=>true,abortForTest=false}={}){
 check(allowed(db.name)&&(!abortForTest||fixture(db.name))&&active(),'Écriture interdite ou interrompue');
 check(Array.isArray(files)&&files.length>0,'Aucun FIT');
 const old=await inspect(db,seed,{active}),all=[...old.files,...files];check(all.length<=MAX,'Capacité de ce prototype atteinte');
 const catalog=await buildCatalog(seed,all,{active}),next=head(seed,catalog,all.length);check(active(),'Interruption');
 await new Promise((ok,no)=>{const tx=db.transaction(STORE,'readwrite'),s=tx.objectStore(STORE),r=s.get('head'),c=s.count(),abort=()=>{try{tx.abort()}catch{}},timer=setInterval(()=>{if(!active())abort()},25);
 tx.oncomplete=()=>{clearInterval(timer);ok()};tx.onabort=()=>{clearInterval(timer);no(Error('Transaction refusée ou annulée'))};
 c.onsuccess=()=>{try{if(!active()||!same(r.result??null,old.head)||c.result!==(old.files.length?old.files.length+1:0)){abort();return}
 let i=0;const write=()=>{if(!active()){abort();return}if(i===files.length){if(abortForTest)abort();else s.put(next,'head');return}const w=s.add(files[i],old.files.length+i+1);i++;w.onsuccess=write};write()}catch{abort()}};
 });return {committed:true,count:all.length};
}
export async function migrate(db,seed,files,options={}){
 const active=options.active??(()=>true),s=await inspect(db,seed,options),expected=await buildCatalog(seed,files,options);
 check(files.length>0&&active(),'Migration vide ou interrompue');
 if(s.files.length){check(s.files.length>=files.length&&same(s.catalog.rows.slice(0,files.length),expected.rows),'Préfixe de migration divergent');return {alreadyMigrated:true,committed:false,count:s.files.length}}
 return {...await append(db,seed,files,options),alreadyMigrated:false};
}
export async function original(options={}){
 const active=options.active??(()=>true),{seed,generation}=await sources();await validateGeneration(seed,generation,{active});
 const db=await openJournal();let j;try{j=await inspectJournal(db,seed,{active})}finally{db.close()}
 check(j.sequence===1&&same(j.deltas[0].expected,sourceIdentity(generation.candidate)),'Source R9I différente de la migration initiale attendue');
 return {seed,reference:j.candidate,files:j.deltas.map(d=>d.fit)};
}
export async function verifyStored(asOf,options={}){
 const active=options.active??(()=>true),o=await original(options),db=await openDB();let s;try{s=await inspect(db,o.seed,options)}finally{db.close()}
 check(s.files.length===o.files.length,'Collection différente de la référence initiale');
 const r=await compareCollection(o.seed,s.files,o.reference,asOf,options);
 const db2=await openDB();let last;try{last=await snapshot(db2)}finally{db2.close()}
 const after=await original(options);check(active()&&same(last.head,s.head)&&same(sourceIdentity(after.reference),sourceIdentity(o.reference))&&same(sourceIdentity(after.seed),sourceIdentity(o.seed)),'Source changée pendant vérification');
 return {report:{...r.report,schema:'R9K-independent-storage-v1',persisted:true,reopened:true,verified:true,sourceR9IPreserved:true,independentOriginals:s.files.length},display:r.display};
}
export function dropFixture(name){check(fixture(name),'Suppression réelle interdite');return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('Nettoyage impossible'))})}
