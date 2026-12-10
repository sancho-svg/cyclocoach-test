import {blank,encode,decode,recover,resumeExplicit} from './h6g3g6-core-sim4e1b-legacy-model.mjs';
export const DB='cyclocoach.core-sim4e1b.legacy.v1';
const fail=m=>{throw Error(m)};
export function openDB(name=DB){return new Promise((resolve,reject)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('copies');r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result)};r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Ouverture bloquée par un autre onglet'));});}
export function removeDB(name){return new Promise((res,rej)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>res();r.onerror=()=>rej(r.error);r.onblocked=()=>rej(Error('Suppression bloquée'));});}
function classify(raw,backup){if(raw===null&&backup===null)return {raw,backup,data:blank(),status:'empty'};try{return {raw,backup,data:decode(raw),status:'ok'}}catch{try{return {raw,backup,data:decode(backup),status:'backup'}}catch{return {raw,backup,data:null,status:'corrupt'}}}}
// Reads and compare-and-swap writes run in one native transaction. Resolve only on commit.
function transaction(db,mode,fn){return new Promise((res,rej)=>{let tx,output,problem;try{tx=db.transaction('copies',mode);const store=tx.objectStore('copies');const a=store.get('primary'),b=store.get('backup');b.onsuccess=()=>{try{output=fn(store,a.result??null,b.result??null,tx)}catch(e){problem=e;tx.abort()}};tx.oncomplete=()=>res(output);tx.onabort=()=>rej(problem??tx.error??Error('Transaction annulée'));tx.onerror=()=>{};}catch(e){rej(e)}});}
export const read=db=>transaction(db,'readonly',(_s,a,b)=>classify(a,b));
function match(expected,a,b){if(expected.raw!==a||expected.backup!==b)fail('Stockage modifié ailleurs : actualiser');}
export function save(db,expected,data,wall=Date.now(),{abort=false,repair=false}={}){return transaction(db,'readwrite',(s,a,b,tx)=>{match(expected,a,b);const cur=classify(a,b);if(repair?cur.status!=='backup':!['ok','empty'].includes(cur.status))fail('Écriture non autorisée');const d=JSON.parse(JSON.stringify(data));d.revision++;d.savedAt=wall;const raw=encode(d);const backup=cur.status==='ok'?a:b;if(backup!==null)s.put(backup,'backup');const write=s.put(raw,'primary');if(abort){write.onsuccess=()=>tx.abort();}return classify(raw,backup);});}
export function restore(db,expected,raw,wall=Date.now()){if(expected.status!=='empty')return Promise.reject(Error('Restauration refusée : stockage non vide'));return save(db,expected,recover(decode(raw),wall),wall);}
export function repair(db,expected,wall=Date.now()){if(expected.status!=='backup')return Promise.reject(Error('Aucun secours disponible'));return save(db,expected,recover(expected.data,wall),wall,{repair:true});}
export function clear(db,expected){return transaction(db,'readwrite',(s,a,b)=>{match(expected,a,b);s.clear();return classify(null,null);});}
export function resumeAt(d,wall=Date.now()){if(d.active?.phase!=='interrupted')fail('Aucune reprise attendue');return resumeExplicit(recover(d,wall));}
// Deliberate corruption restricted to temporary test database names, never the main database.
export function damageForTest(db,key){if(!db.name.startsWith(DB+'.test.')||!['primary','backup'].includes(key))return Promise.reject(Error('Diagnostic isolé uniquement'));return transaction(db,'readwrite',(s)=>{s.put('corruption simulée',key);});}
