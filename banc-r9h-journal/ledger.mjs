// R9H: immutable FIT deltas; fixture-only persistence until integration is validated.
import {verify,hash,seal} from '../banc-r8f2-stockage/storage.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {makeGeneration} from '../banc-r9f-generation/store.mjs';
import {auditAppend} from '../banc-r9g-context/reader.mjs';
import {appendStored} from '../banc-r9b2-fit/single.mjs';
import {directory,extract} from '../banc-r8b-sources/zip.mjs';
const check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const MAX_TEST_DELTAS=32;
export async function makeDelta(parent,candidate,sequence,{active=()=>true}={}){
 check(Number.isSafeInteger(sequence)&&sequence>=1&&sequence<=MAX_TEST_DELTAS&&active(),'Séquence ou interruption');
 const g=await makeGeneration(parent,candidate,{active});
 const report=await auditAppend(parent,g,{active});
 const raw=await candidate.zip.arrayBuffer(),entry=directory(raw).at(-1),bytes=await extract(raw,entry,{active});
 check(active(),'Interruption');
 return {schema:'R9H-fit-delta-v1',sequence,parent:[...sourceIdentity(parent)],expected:[...sourceIdentity(candidate)],fit:new Blob([bytes]),index:candidate.index};
}
export async function applyDelta(parent,d,sequence,{active=()=>true}={}){
 check(active(),'Interruption');
 check(d?.schema==='R9H-fit-delta-v1'&&d.sequence===sequence&&Number.isSafeInteger(sequence)&&sequence>=1&&sequence<=MAX_TEST_DELTAS,'Séquence divergente');
 await verify(parent,{active});
 check(same(d.parent,sourceIdentity(parent)),'Parent divergent');
 check(d.fit instanceof Blob&&d.fit.size>=14&&d.fit.size<=16*1024*1024&&typeof d.index==='string'&&d.index.length<=16*1024*1024,'Delta invalide');
 const raw=await d.fit.arrayBuffer(),id=await hash(raw);
 check(active(),'Interruption');
 const zip=appendStored(await parent.zip.arrayBuffer(),'r9-import/'+id+'.fit',new Uint8Array(raw));
 const candidate=await seal(parent.json,new Blob([zip]),JSON.parse(d.index),{active});
 check(candidate.index===d.index&&same(sourceIdentity(candidate),d.expected),'Empreinte de génération divergente');
 const g=await makeGeneration(parent,candidate,{active});await auditAppend(parent,g,{active});
 check(active(),'Interruption');return candidate;
}
export async function replay(seed,deltas,{active=()=>true}={}){
 check(Array.isArray(deltas)&&deltas.length<=MAX_TEST_DELTAS,'Journal hors limites de ce banc');
 await verify(seed,{active});let b=seed;
 for(let i=0;i<deltas.length;i++)b=await applyDelta(b,deltas[i],i+1,{active});
 check(active(),'Interruption');return b;
}
export const FIXTURE_PREFIX='cyclocoach-r9h-delta-fixture-';
const STORE='journal';
function fixture(name){check(typeof name==='string'&&name.startsWith(FIXTURE_PREFIX)&&name.length>FIXTURE_PREFIX.length,'Base réelle interdite dans R9H')}
export function openFixture(name){fixture(name);return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onblocked=()=>{failed=true;no(Error('Base occupée'))};r.onerror=()=>no(Error('Ouverture impossible'));r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)}})}
export function snapshot(db){fixture(db.name);return new Promise((ok,no)=>{const tx=db.transaction(STORE,'readonly'),s=tx.objectStore(STORE),h=s.get('head'),rows=s.getAll(IDBKeyRange.bound(1,MAX_TEST_DELTAS));tx.oncomplete=()=>ok({head:h.result??null,deltas:rows.result});tx.onabort=()=>no(Error('Lecture annulée'))})}
export async function readLedger(db,seed,options={}){
 const s=await snapshot(db),candidate=await replay(seed,s.deltas,options);
 check(s.deltas.length===0?s.head===null:s.head?.sequence===s.deltas.length&&same(s.head.source,sourceIdentity(candidate)),'Pointeur divergent');
 return {candidate,sequence:s.deltas.length};
}
export async function appendFixture(db,seed,d,{active=()=>true,abortForTest=false}={}){
 fixture(db.name);check(active(),'Interruption');
 const prior=await readLedger(db,seed,{active});
 check(d.sequence===prior.sequence+1,'Séquence périmée');
 const candidate=await applyDelta(prior.candidate,d,d.sequence,{active});
 check(active(),'Interruption');
 const expected=prior.sequence?{sequence:prior.sequence,source:[...sourceIdentity(prior.candidate)]}:null;
 await new Promise((ok,no)=>{const tx=db.transaction(STORE,'readwrite'),s=tx.objectStore(STORE),r=s.get('head');const abort=()=>{try{tx.abort()}catch{}},timer=setInterval(()=>{if(!active())abort()},25);
 tx.oncomplete=()=>{clearInterval(timer);ok()};tx.onabort=()=>{clearInterval(timer);no(Error('Transaction refusée ou annulée'))};
 r.onsuccess=()=>{try{if(!active()||!same(r.result??null,expected)){abort();return}const w=s.add(d,d.sequence);w.onsuccess=()=>{if(abortForTest||!active()){abort();return}s.put({sequence:d.sequence,source:[...sourceIdentity(candidate)]},'head')}}catch{abort()}};
 });
 // A committed delta remains committed even if a later read is cancelled.
 return {committed:true,sequence:d.sequence};
}
export function dropFixture(name){fixture(name);return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('Nettoyage impossible'))})}
