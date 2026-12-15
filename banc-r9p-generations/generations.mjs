// R9P: shared immutable originals, ten verified generation pointers, atomic append.
import {verify} from '../banc-r8f2-stockage/storage.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {inspectCollection} from '../banc-r9j-collection/reader.mjs';
import {requireCollection,checkedContext} from '../banc-r9l-direct/reader.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB as openLive,inspect as inspectLive} from '../banc-r9k-storage/store.mjs';
export const DB_NAME='cyclocoach-r9p-generations-v1',PREFIX=DB_NAME+'-fixture-',KEEP=10;
const STORE='snapshots',MAX=10000,check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fixture=n=>typeof n==='string'&&n.startsWith(PREFIX)&&n.length>PREFIX.length;
const allowed=n=>n===DB_NAME||fixture(n);
export function openDB(name=DB_NAME,{create=false}={}){
 check(allowed(name),'Base interdite');
 return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>{if(create)r.result.createObjectStore(STORE);else{failed=true;r.transaction.abort();no(Error('Sauvegardes absentes'))}};r.onblocked=()=>{failed=true;no(Error('Base occupée'))};r.onerror=()=>no(Error('Ouverture impossible'));r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)};});
}
export function read(db){
 check(allowed(db.name),'Base interdite');
 return new Promise((ok,no)=>{const tx=db.transaction(STORE,'readonly'),s=tx.objectStore(STORE),k=s.getAllKeys(undefined,MAX+3),v=s.getAll(undefined,MAX+3);
 tx.oncomplete=()=>{try{const keys=k.result,values=v.result;if(!keys.length){ok(null);return}const n=keys.length-2;check(n>=1&&n<=MAX&&keys[n]==='meta'&&keys[n+1]==='seed'&&keys.slice(0,n).every((x,i)=>x===i+1),'Inventaire invalide');ok({seed:values[n+1],meta:values[n],files:values.slice(0,n)})}catch(e){no(e)}};tx.onabort=()=>no(Error('Lecture annulée'));});
}
export async function validate(s,{active=()=>true}={}){
 check(s?.meta?.schema==='R9P-generations-v1'&&active(),'Sauvegarde absente ou interrompue');
 const {seed,meta,files}=s;await verify(seed,{active});
 check(same(meta.base,sourceIdentity(seed))&&Array.isArray(meta.generations)&&meta.generations.length>=1&&meta.generations.length<=KEEP,'Métadonnées invalides');
 const gs=meta.generations;check(gs.every((g,i)=>Number.isSafeInteger(g.sequence)&&g.sequence>=1&&Number.isSafeInteger(g.count)&&g.count>=1&&g.count<=files.length&&(!i||g.sequence===gs[i-1].sequence+1&&g.count>gs[i-1].count))&&gs.at(-1).count===files.length&&gs.length===Math.min(KEEP,gs.at(-1).sequence),'Ordre des générations invalide');
 let catalog;
 for(const g of gs){catalog=await buildCatalog(seed,files.slice(0,g.count),{active});check(same(g.catalog,catalog.source)&&active(),'Génération altérée');}
 return {seed,meta,files,catalog};
}
export async function save(db,seed,collection,{active=()=>true,abortForTest=false}={}){
 check(allowed(db.name)&&(!abortForTest||fixture(db.name))&&active(),'Écriture interdite ou interrompue');
 requireCollection(seed,collection);
 const catalog=await buildCatalog(seed,collection.files,{active});
 check(same(catalog.source,collection.head.catalog),'Source divergente');
 const stored=await read(db),old=stored?await validate(stored,{active}):null;
 if(old){check(same(sourceIdentity(old.seed),sourceIdentity(seed))&&collection.files.length>=old.files.length&&same(catalog.rows.slice(0,old.files.length),old.catalog.rows),'Historique divergent ou plus ancien');
 if(collection.files.length===old.files.length)return {committed:false,unchanged:true,generations:old.meta.generations.length};}
 check(collection.files.length<=MAX&&active(),'Capacité ou interruption');
 const g={sequence:(old?.meta.generations.at(-1).sequence??0)+1,count:collection.files.length,catalog:[...catalog.source]};
 const meta={schema:'R9P-generations-v1',base:[...sourceIdentity(seed)],generations:[...(old?.meta.generations??[]),g].slice(-KEEP)};
 const n=old?.files.length??0;
 await new Promise((ok,no)=>{const tx=db.transaction(STORE,'readwrite'),s=tx.objectStore(STORE),r=s.get('meta'),c=s.count(),abort=()=>{try{tx.abort()}catch{}},timer=setInterval(()=>{if(!active())abort()},25);
 tx.oncomplete=()=>{clearInterval(timer);ok()};tx.onabort=()=>{clearInterval(timer);no(Error('Transaction refusée ou annulée'))};
 c.onsuccess=()=>{try{if(!active()||!same(r.result??null,old?.meta??null)||c.result!==(old?n+2:0)){abort();return}
 if(!old)s.add(seed,'seed');let i=n;const write=()=>{if(!active()){abort();return}if(i===collection.files.length){if(abortForTest)abort();else s.put(meta,'meta');return}const w=s.add(collection.files[i],i+1);i++;w.onsuccess=write};write();
 }catch{abort()}};
 });return {committed:true,unchanged:false,generations:meta.generations.length};
}
export async function select(s,sequence,options={}){
 const v=await validate(s,options),g=v.meta.generations.find(x=>x.sequence===sequence);check(g,'Génération non disponible');
 const files=v.files.slice(0,g.count),catalog=await buildCatalog(v.seed,files,options);
 return {seed:v.seed,collection:requireCollection(v.seed,{files,catalog,head:{schema:'R9K-head-v1',base:[...v.meta.base],catalog:[...g.catalog],count:g.count}})};
}
async function live(options){const seed=await readSeed(),db=await openLive();try{return {seed,collection:requireCollection(seed,await inspectLive(db,seed,options))}}finally{db.close()}}
export async function saveCurrent(options={}){
 const {seed,collection}=await live(options);const db=await openDB(undefined,{create:true});try{return await save(db,seed,collection,options)}finally{db.close()}
}
export async function reviewCurrent(asOf,options={}){
 const active=options.active??(()=>true),db=await openDB();let s;try{s=await read(db)}finally{db.close()}
 const v=await validate(s,options),g=v.meta.generations.at(-1),{seed,collection}=await select(v,g.sequence,options);
 const raw=await inspectCollection(seed,collection.files,options),c=checkedContext(raw,collection,asOf);
 const current=await live(options);check(active()&&same(current.collection.head,collection.head),'Sauvegarde différente de la source courante');
 const db2=await openDB();let after;try{after=await validate(await read(db2),options)}finally{db2.close()}
 check(active()&&same(after.meta,v.meta),'Sauvegarde modifiée pendant la relecture');
 return {report:{schema:'R9P-generation-review-v1',activities:c.summary.context.activities,independentFITs:collection.files.length,generations:v.meta.generations.length,retention:KEEP,sharedOriginalArchives:2,verified:true,reopened:true,currentSourcesMatch:true,activeApplicationModified:false,automaticTriggerIntegrated:false,coach:c.summary},display:c.display};
}
export function dropFixture(name){check(fixture(name),'Suppression réelle interdite');return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('Nettoyage impossible'))})}
