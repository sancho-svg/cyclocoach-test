// R9I : migration sans effacement, journal isolé, jamais de retour silencieux.
import {makeDelta,replay,applyDelta,MAX_TEST_DELTAS} from '../banc-r9h-journal/ledger.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {validateGeneration,read as readGeneration} from '../banc-r9f-generation/store.mjs';
import {openExistingGeneration} from '../banc-r9g-context/reader.mjs';
import {openExisting} from '../banc-r8o-derive/reader.mjs';
import {readCandidate,verify} from '../banc-r8f2-stockage/storage.mjs';
import {inspectCoach,publicSummary,lines} from '../banc-r9d-coach/review.mjs';
export const DB_NAME='cyclocoach-r9i-history-journal-v1',FIXTURE_PREFIX=DB_NAME+'-fixture-';
const STORE='journal',check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fixture=n=>typeof n==='string'&&n.startsWith(FIXTURE_PREFIX)&&n.length>FIXTURE_PREFIX.length;
const allowed=n=>n===DB_NAME||fixture(n);
export function openJournal(name=DB_NAME,{create=false}={}){
 check(allowed(name),'Base interdite');
 return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;
 r.onupgradeneeded=()=>{if(create)r.result.createObjectStore(STORE);else{failed=true;r.transaction.abort();no(Error('Journal absent'))}};
 r.onblocked=()=>{failed=true;no(Error('Base occupée'))};r.onerror=()=>no(Error('Ouverture impossible'));
 r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)};
 });
}
export function snapshot(db){
 check(allowed(db.name),'Base interdite');
 return new Promise((ok,no)=>{const tx=db.transaction(STORE,'readonly'),s=tx.objectStore(STORE),keys=s.getAllKeys(undefined,MAX_TEST_DELTAS+2),values=s.getAll(undefined,MAX_TEST_DELTAS+2);
 tx.oncomplete=()=>{try{const ks=keys.result,vs=values.result,head=ks.indexOf('head');if(ks.length===0){ok({head:null,deltas:[]});return}check(head===ks.length-1&&head>=1&&head<=MAX_TEST_DELTAS&&ks.slice(0,head).every((k,i)=>k===i+1),'Clés de journal invalides');ok({head:vs[head],deltas:vs.slice(0,head)})}catch(e){no(e)}};
 tx.onabort=()=>no(Error('Lecture annulée'));
 });
}
export async function inspectJournal(db,seed,options={}){
 const active=options.active??(()=>true),s=await snapshot(db),candidate=await replay(seed,s.deltas,{active});
 check(active(),'Interruption');
 check(s.deltas.length===0?s.head===null:same(s.head,{sequence:s.deltas.length,source:[...sourceIdentity(candidate)]}),'Pointeur divergent');
 return {candidate,sequence:s.deltas.length,deltas:s.deltas};
}
export async function appendJournal(db,seed,d,{active=()=>true,abortForTest=false}={}){
 check(allowed(db.name)&&(!abortForTest||fixture(db.name))&&active(),'Écriture interdite ou interrompue');
 const prior=await inspectJournal(db,seed,{active});
 check(d.sequence===prior.sequence+1,'Séquence périmée');
 const candidate=await applyDelta(prior.candidate,d,d.sequence,{active});
 check(active(),'Interruption');
 const expected=prior.sequence?{sequence:prior.sequence,source:[...sourceIdentity(prior.candidate)]}:null;
 await new Promise((ok,no)=>{const tx=db.transaction(STORE,'readwrite'),s=tx.objectStore(STORE),r=s.get('head'),count=s.count();const abort=()=>{try{tx.abort()}catch{}},timer=setInterval(()=>{if(!active())abort()},25);
 tx.oncomplete=()=>{clearInterval(timer);ok()};tx.onabort=()=>{clearInterval(timer);no(Error('Transaction refusée ou annulée'))};
 count.onsuccess=()=>{try{if(!active()||!same(r.result??null,expected)||count.result!==(prior.sequence?prior.sequence+1:0)){abort();return}const w=s.add(d,d.sequence);w.onsuccess=()=>{if(abortForTest||!active()){abort();return}s.put({sequence:d.sequence,source:[...sourceIdentity(candidate)]},'head')}}catch{abort()}};
 });
 return {committed:true,sequence:d.sequence};
}
export async function migrateFirst(db,seed,g,options={}){
 const active=options.active??(()=>true);check(active(),'Interruption');
 await validateGeneration(seed,g,{active});
 const prior=await inspectJournal(db,seed,{active});
 if(prior.sequence){check(same(prior.deltas[0].expected,sourceIdentity(g.candidate)),'Premier ajout différent de R9F');return {committed:false,alreadyMigrated:true,sequence:prior.sequence}}
 const d=await makeDelta(seed,g.candidate,1,{active});
 return {...await appendJournal(db,seed,d,options),alreadyMigrated:false};
}
export async function sources(){
 const a=await openExisting();let seed;try{seed=await readCandidate(a)}finally{a.close()}
 const b=await openExistingGeneration();let generation;try{generation=await readGeneration(b)}finally{b.close()}
 check(seed&&generation,'Sources initiales absentes');return {seed,generation};
}
export async function verifyStored(asOf,options={}){
 const active=options.active??(()=>true),{seed,generation}=await sources();
 await validateGeneration(seed,generation,{active});
 const db=await openJournal();let r;try{r=await inspectJournal(db,seed,{active})}finally{db.close()}
 check(r.sequence>=1&&same(r.deltas[0].expected,sourceIdentity(generation.candidate)),'Premier ajout absent ou divergent');
 const coach=await inspectCoach(r.candidate,asOf,options),summary=publicSummary(coach);
 check(summary.context.activities===generation.summary.before+r.sequence&&Object.values(summary.context.permissions).every(v=>v===false),'Contexte divergent');
 const after=await sources();await verify(after.seed,{active});await validateGeneration(after.seed,after.generation,{active});
 check(same(sourceIdentity(seed),sourceIdentity(after.seed))&&same(sourceIdentity(generation.candidate),sourceIdentity(after.generation.candidate))&&active(),'Sources changées');
 const db2=await openJournal();let last;try{last=await snapshot(db2)}finally{db2.close()}
 check(same(last.head,{sequence:r.sequence,source:[...sourceIdentity(r.candidate)]})&&active(),'Journal changé pendant analyse');
 return {report:{schema:'R9I-journal-verified-v1',sequence:r.sequence,activities:summary.context.activities,initialActivities:generation.summary.before,sourceR8F2Preserved:true,sourceR9FPreserved:true,firstDeltaMatchesR9F:true,reopened:true,verified:true,readOnly:true,activeApplicationModified:false,activationAuthorized:false,coach:summary},display:lines(coach)};
}
export function dropFixture(name){check(fixture(name),'Suppression réelle interdite');return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('Nettoyage impossible'))})}
