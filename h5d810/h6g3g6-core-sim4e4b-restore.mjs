import {DB} from './h6g3g6-core-sim4e4b-store.mjs';
import {decryptArchive} from './h6g3g6-core-sim4e4b-crypto.mjs';
import {inspectBytes,digest} from './h6g3g6-core-sim4e4b-compression.mjs';
import {DB as LEGACY} from './h6g3g6-core-sim4e4b-legacy-idb.mjs';
const names=['meta','activities','samples','plans','events'];
const previews=new WeakMap();
const fail=m=>{throw Error(m)};
function allowed(db){if(db.name!==DB&&!db.name.startsWith(DB+'.test.'))fail('Base E4B uniquement')}
const key=(n,x)=>n==='meta'?x.key:n==='activities'?x.id:[x.id,x.seq];
const ordered=(n,rows)=>[...rows].sort((a,b)=>indexedDB.cmp(key(n,a),key(n,b)));
export async function preview(bytes,pass){const r=await decryptArchive(bytes,pass);try{const {data}=await inspectBytes(r.bytes);if(!data.activities.length)fail('Archive vide : aucune activité à restaurer');if(data.meta[0].revision>=Number.MAX_SAFE_INTEGER-1||data.activities.some(a=>Object.hasOwn(a,'checkpoint')||Object.hasOwn(a,'phase')&&a.phase!=='ended'))fail('Point actif ou révision non restaurable');const token=Object.freeze({activities:data.activities.length,samples:data.samples.length,plans:data.plans.length,events:data.events.length,revision:data.meta[0].revision,sha256:await digest(r.bytes)});previews.set(token,data);return token}finally{r.bytes.fill(0)}}
export const cancel=token=>previews.delete(token);
export async function restore(db,token,confirmed,{abort=false}={}){allowed(db);if(confirmed!==true)fail('Confirmation explicite requise');const data=previews.get(token);if(!data)fail('Aperçu absent, annulé ou déjà utilisé');previews.delete(token);return new Promise((ok,no)=>{let t,err;try{t=db.transaction(names,'readwrite');t.oncomplete=()=>ok({restored:true,...token});t.onabort=()=>no(err??t.error??Error('Transaction annulée'));t.onerror=()=>{};const guard=fn=>()=>{try{fn()}catch(e){err=e;t.abort()}};let left=names.length;for(const n of names){const q=t.objectStore(n).count();q.onsuccess=guard(()=>{if(q.result!==0)fail('Base occupée : aucun écrasement');if(--left===0){for(const k of names)for(const row of data[k])t.objectStore(k).add(row);if(abort){t.abort();return}for(const k of names){const read=t.objectStore(k).getAll();read.onsuccess=guard(()=>{if(JSON.stringify(read.result)!==JSON.stringify(ordered(k,data[k])))fail('Relecture transactionnelle non identique')})}}})}}catch(e){try{t?.abort()}catch{}no(e)}})}
export async function temporaryNames(){if(typeof indexedDB.databases!=='function')return null;return (await indexedDB.databases()).map(x=>x.name).filter(n=>typeof n==='string'&&(n.startsWith(DB+'.test.')||n.startsWith(LEGACY+'.test.'))).sort()}
