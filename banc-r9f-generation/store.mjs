// R9F: immutable first candidate generation, separate from R8F2 and active application.
import {verify} from '../banc-r8f2-stockage/storage.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {compareManifests} from '../banc-r9b-actualisation/refresh.mjs';
export const DB_NAME='cyclocoach-r9f-generation-isolated-v1';
const KEY='generation-1',STORE='generations',check=(v,m)=>{if(!v)throw Error(m)};
const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
const allowed=n=>n===DB_NAME||n.startsWith(DB_NAME+'-fixture-');
export async function makeGeneration(base,candidate,options={}){
 const active=options.active??(()=>true);check(active(),'Interruption');
 await verify(base,{active});await verify(candidate,{active});
 const summary=compareManifests(JSON.parse(base.index),JSON.parse(candidate.index));
 check(candidate.jsonHash===base.jsonHash&&summary.added===1&&summary.after===summary.before+1,'Génération non admissible');
 check(active(),'Interruption');
 return {schema:'R9F-generation-v1',baseSource:sourceIdentity(base),candidate,summary};
}
export async function validateGeneration(base,g,options={}){
 check(g?.schema==='R9F-generation-v1'&&same(g.baseSource,sourceIdentity(base)),'Source initiale différente');
 const expected=await makeGeneration(base,g.candidate,options);
 check(JSON.stringify(g.summary)===JSON.stringify(expected.summary),'Comptages divergents');
 return {schema:'R9F-verified-generation-v1',...expected.summary,originalPreserved:true,isolated:true,activeApplicationModified:false,activationAuthorized:false};
}
export function openDB(name=DB_NAME){
 check(allowed(name),'Base interdite');
 return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let blocked=false;r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onblocked=()=>{blocked=true;no(Error('Base occupée'))};r.onerror=()=>no(Error('Ouverture impossible'));r.onsuccess=()=>{if(blocked){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)};});
}
export function read(db){
 check(allowed(db.name),'Base interdite');
 return new Promise((ok,no)=>{const tx=db.transaction(STORE,'readonly'),r=tx.objectStore(STORE).get(KEY);tx.oncomplete=()=>ok(r.result??null);tx.onabort=()=>no(Error('Relecture impossible'));});
}
export function add(db,g,{active=()=>true,abortForTest=false}={}){
 check(allowed(db.name)&&(!abortForTest||db.name.startsWith(DB_NAME+'-fixture-')),'Base ou annulation interdite');
 check(active(),'Interruption');
 return new Promise((ok,no)=>{const tx=db.transaction(STORE,'readwrite');const abort=()=>{try{tx.abort()}catch{}};const timer=setInterval(()=>{if(!active())abort()},25);
 tx.oncomplete=()=>{clearInterval(timer);ok()};tx.onabort=()=>{clearInterval(timer);no(Error('Écriture annulée ou génération déjà présente'))};
 try{const r=tx.objectStore(STORE).add(g,KEY);r.onsuccess=()=>{if(abortForTest||!active())abort()};}catch{abort();}
 });
}
export async function reopen(name=DB_NAME){const db=await openDB(name);try{return await read(db)}finally{db.close()}}
export async function saveGeneration(base,g,{active=()=>true,name=DB_NAME,abortForTest=false}={}){
 const verified=await validateGeneration(base,g,{active});
 const db=await openDB(name);try{await add(db,g,{active,abortForTest})}finally{db.close()}
 // A successful IDB transaction must never be reported as rolled back if verification is interrupted.
 try{const stored=await reopen(name);const report=await validateGeneration(base,stored,{active});check(same(sourceIdentity(stored.candidate),sourceIdentity(g.candidate)),'Relecture différente');return {...report,persisted:true,reopened:true,verified:true};}
 catch(e){return {...verified,persisted:true,reopened:false,verified:false,reviewRequired:true};}
}
export function dropFixture(name){check(name.startsWith(DB_NAME+'-fixture-'),'Suppression interdite');return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('Nettoyage impossible'));})}
