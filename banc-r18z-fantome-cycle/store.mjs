// R18Z: isolated successor fixture journal, guarded start, explicit missing-FIT closure.
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {previewGhostAppointments,transitionGhost} from '../banc-r18u-fantome-calendrier/calendar.mjs';
import {evaluateGhost} from '../banc-r18v-fantome-bilan/evaluate.mjs';
import {preparePredeparture} from '../banc-r18y-fantome-predepart/gate.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const ck=(b,m)=>{if(!b)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),clone=x=>structuredClone(x);
const SCHEMA='R18Z-fixture-cycle-v1',nameOK=n=>typeof n==='string'&&/^cyclocoach-r18z-fixture-[A-Za-z0-9_-]{1,60}$/.test(n),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const encoded=x=>new TextEncoder().encode(JSON.stringify(x));
const generationKey=n=>'generation-'+String(n).padStart(6,'0');
const key=(db)=>ck(nameOK(db?.name),'fixture-database-required');
function checkState(x,now){
 ck(x?.ghostLedger&&x?.monthlyLedger&&Array.isArray(x.history)&&x.history.length<=1200,'invalid-state');
 const today=localDay(now),g=x.ghostLedger,m=x.monthlyLedger;
 previewGhostAppointments({mode:'simulation',ghostLedger:g,monthlyLedger:m,expectedGhostRevision:g.revision,expectedMonthlyRevision:m.revision,today,planning:{schema:'R11Q-planning-preview-v1',asOf:today,activePrescription:false,plannedSlots:0,rows:[]},context:{schema:'R10R-training-context-v1',activePrescription:false,caution:'no-reported-alert'}});
 const terminal=g.months.filter(r=>['completed','interrupted','non-evaluable'].includes(r.state)),ids=new Set(),periods=new Set();
 for(const h of x.history){
  const r=terminal.find(q=>q.month===h.month);
  ck(r&&r.referenceKey===h.referenceKey&&r.state===h.state&&hex(h.referenceKey)&&!periods.has(h.month)&&h.reason===r.reason,'invalid-attempt');
  if(h.fitPresence==='missing')ck(h.actualKey===null&&['interrupted','non-evaluable'].includes(r.state)&&h.chronometric==='non-evaluable','invented-missing-fit');
  else {ck(h.fitPresence==='present'&&hex(h.actualKey)&&!ids.has(h.actualKey)&&h.actualKey!==h.referenceKey,'invalid-fit-identity');ids.add(h.actualKey)}
  ck(r.state==='completed'?h.fitPresence==='present'&&['faster','equal','slower'].includes(h.chronometric):h.chronometric==='non-evaluable','invalid-result');
  periods.add(h.month);
 }
 ck(terminal.length===x.history.length,'incomplete-attempt-history');
 const started=g.months.find(r=>r.state==='started');
 if(!started)ck(x.activeAttempt===null,'orphan-start');
 else {const a=x.activeAttempt;ck(a&&a.referenceKey===started.referenceKey&&a.date===started.date&&hex(a.reviewKey)&&Number.isSafeInteger(a.startedAt)&&a.startedAt<=now&&localDay(a.startedAt)===a.date,'unqualified-start')}

}
async function seal(body){const digest=await hash(encoded(body));return {...body,digest}}
async function verify(x,index,prev){
 ck(x?.schema===SCHEMA&&x.simulationOnly===true&&x.revision===index&&Number.isSafeInteger(x.createdAt)&&x.createdAt>=0&&hex(x.digest)&&x.previousDigest===(prev?.digest??null)&&(!prev||x.createdAt>prev.createdAt),'generation-invalid');
 const {digest,...body}=x;ck(await hash(encoded(body))===digest,'generation-corrupt');checkState(x.state,x.createdAt);
 if(prev){
  const a=prev.state,b=x.state;
  ck(b.ghostLedger.revision>=a.ghostLedger.revision&&b.ghostLedger.revision<=a.ghostLedger.revision+1&&b.monthlyLedger.revision>=a.monthlyLedger.revision&&b.monthlyLedger.revision<=a.monthlyLedger.revision+1&&b.history.length>=a.history.length&&b.history.length<=a.history.length+1&&same(b.history.slice(0,a.history.length),a.history),'generation-divergent');
  for(const r of a.ghostLedger.months.filter(q=>['completed','interrupted','non-evaluable'].includes(q.state)))ck(same(r,b.ghostLedger.months.find(q=>q.month===r.month)),'immutable-attempt');
  ck(same(a.monthlyLedger.lastAssessment,b.monthlyLedger.lastAssessment),'ftp-history-changed');
  if(a.activeAttempt&&b.activeAttempt)ck(same(a.activeAttempt,b.activeAttempt),'start-binding-changed');
 }
 return x;
}
export function openFixture(name){ck(nameOK(name),'fixture-database-required');return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>r.result.createObjectStore('journal');r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();if(failed)db.close();else ok(db)};r.onerror=()=>no(Error('open-refused'));r.onblocked=()=>{failed=true;no(Error('blocked'))}})}
async function snapshot(db,expected=null){
 key(db);const rows=await new Promise((ok,no)=>{const t=db.transaction('journal','readonly'),st=t.objectStore('journal'),k=st.getAllKeys(),v=st.getAll();t.oncomplete=()=>ok(k.result.map((key,i)=>[key,v.result[i]]));t.onerror=t.onabort=()=>no(Error('read-refused'))});
 if(rows.length===0)return null;
 ck(rows.length<=514,'journal-limit');const map=new Map(rows),h=map.get('head');ck(h&&Number.isSafeInteger(h.revision)&&h.revision>=0&&rows.length===h.revision+2,'journal-structure');
 let prior=null;for(let i=0;i<=h.revision;i++)prior=await verify(map.get(generationKey(i)),i,prior);
 ck(same(prior,h),'head-divergent');if(expected)ck(same(map.get(generationKey(expected.revision)),expected),'commit-generation-divergent');return clone(h);
}
export const readFixture=snapshot;
async function atomic(db,old,next,{active,abortBeforeCommit=false}){
 key(db);ck(active(),'interrupted');
 await new Promise((ok,no)=>{const tx=db.transaction('journal','readwrite'),st=tx.objectStore('journal'),r=st.get('head'),g=st.get(generationKey(next.revision));let applied=false;
  const proceed=()=>{if(applied||r.readyState!=='done'||g.readyState!=='done')return;applied=true;try{ck(active()&&same(r.result??null,old)&&g.result===undefined,'concurrent-or-interrupted');st.add(next,generationKey(next.revision));st.put(next,'head');if(abortBeforeCommit||!active())tx.abort()}catch{tx.abort()}};
  r.onsuccess=proceed;g.onsuccess=proceed;tx.oncomplete=ok;tx.onabort=tx.onerror=()=>no(Error('transaction-aborted'));
 });
 try{const current=await snapshot(db,next);ck(current&&current.revision>=next.revision,'readback-divergent');return {committed:true,postWriteVerified:true,revision:current.revision,head:current,simulationOnly:true,realDatabaseModified:false}}
 catch{return {committed:true,postWriteVerified:false,revision:next.revision,head:null,simulationOnly:true,realDatabaseModified:false}};
}
export async function initializeFixture(db,{mode,explicit,now,ghostLedger,monthlyLedger,active=()=>true}={}){
 key(db);ck(mode==='simulation'&&explicit===true&&active()&&Number.isSafeInteger(now)&&now>=0&&ghostLedger?.revision===0&&monthlyLedger?.revision===0&&ghostLedger.months.length===0&&monthlyLedger.months.length===0,'initialization-refused');
 const old=await snapshot(db);ck(old===null,'already-initialized');
 const state={ghostLedger:clone(ghostLedger),monthlyLedger:clone(monthlyLedger),history:[],activeAttempt:null};checkState(state,now);
 const next=await seal({schema:SCHEMA,simulationOnly:true,revision:0,createdAt:now,previousDigest:null,state});
 return atomic(db,old,next,{active});
}
export async function commitFixture(db,command,{active=()=>true,abortBeforeCommit=false}={}){
 key(db);ck(command?.mode==='simulation'&&command.explicit===true&&active(),'explicit-fixture-required');const c=clone(command),old=await snapshot(db);
 ck(old&&old.revision===c.expectedRevision&&old.revision<512&&Number.isSafeInteger(c.now)&&c.now>old.createdAt,'stale-revision-or-time');
 const s=clone(old.state),today=localDay(c.now),common={mode:'simulation',ghostLedger:s.ghostLedger,monthlyLedger:s.monthlyLedger,expectedGhostRevision:s.ghostLedger.revision,expectedMonthlyRevision:s.monthlyLedger.revision};
 let x,runtime=null,activeAttempt=s.activeAttempt;
 if(c.kind==='preview')x=previewGhostAppointments({...c.input,...common,today});
 else if(c.kind==='defer')x=transitionGhost({...c.input,...common,date:today,action:'defer'});
 else if(c.kind==='start'){
  ck(!s.activeAttempt&&c.input?.predeparture?.referenceKey===c.input?.referenceKey&&c.input?.start?.explicit===true,'guarded-start-required');
  const q=await preparePredeparture({...c.input.predeparture,mode:'simulation',active});
  ck(q.status==='simulation-review-ready'&&q.session&&hex(q.privateReviewKey),'predeparture-refused');
  const start=q.session.begin({...c.input.start,wallMs:c.now});
  ck(start.status==='aligning'&&active(),'original-start-unqualified');
  x=transitionGhost({...common,date:today,action:'start',referenceKey:c.input.referenceKey,dayReview:true});
  activeAttempt={date:today,referenceKey:c.input.referenceKey,reviewKey:q.privateReviewKey,startedAt:c.now};
  runtime=q.session;
 }else if(c.kind==='close-missing'){
  const a=s.activeAttempt;
  ck(a&&c.input?.referenceKey===a.referenceKey&&c.input?.date===a.date&&c.input?.actualFitAvailable===false&&['interrupted','non-evaluable'].includes(c.input?.outcome),'missing-fit-review-required');
  const action=c.input.outcome==='interrupted'?'interrupt':'invalidate',reason=c.input.reason;
  ck(action==='interrupt'?['unsafe','user-unavailable'].includes(reason):reason==='invalid-test','missing-fit-reason-required');
  // The missing FIT never receives an invented identity or chronometric result.
  x=transitionGhost({...common,date:a.date,action,referenceKey:a.referenceKey,reason});
  x.history=[...s.history,{month:a.date.slice(0,7),referenceKey:a.referenceKey,actualKey:null,fitPresence:'missing',state:c.input.outcome,reason,chronometric:'non-evaluable'}];activeAttempt=null;
 }else if(c.kind==='settle'){
  const date=c.input?.date,a=s.activeAttempt,b=c.input?.binding;
  ck(a&&a.date===date&&date<=today&&b?.referenceKey===a.referenceKey&&c.input.review?.reviewKey===a.reviewKey&&c.input.review?.referenceKey===b.referenceKey&&c.input.review?.actualKey===b.actualKey&&hex(b?.actualKey)&&!s.history.some(h=>h.actualKey===b.actualKey)&&c.input.actualRaw instanceof ArrayBuffer&&c.input.actualRaw.byteLength>=14&&c.input.actualRaw.byteLength<=16*1024*1024,'settlement-date-or-identity-invalid');
  const sessions=readFIT(c.input.actualRaw).filter(m=>m.global===18),sf=sessions[0]?.fields,begin=631065600000+sf?.[2]*1000;
  ck(sessions.length===1&&Number.isSafeInteger(sf?.[2])&&Number.isSafeInteger(sf?.[7])&&sf[7]>0&&localDay(begin)===date&&begin>=a.startedAt-15000&&begin<=a.startedAt+60000&&begin+sf[7]<=c.now,'session-not-complete-or-start-divergent');
  const result=await evaluateGhost({...c.input,mode:'simulation',active});
  ck(active(),'interrupted');const action=result.status==='evaluated'?'complete':result.status==='interrupted'?'interrupt':'invalidate',reason=action==='complete'?null:action==='interrupt'?'unsafe':'invalid-test';
  x=transitionGhost({...common,date,action,referenceKey:a.referenceKey,reason,comparable:result.status==='evaluated'});
  const state=x.ghostLedger.months.find(r=>r.month===date.slice(0,7)).state;
  x.history=[...s.history,{month:date.slice(0,7),referenceKey:a.referenceKey,actualKey:b.actualKey,fitPresence:'present',state,reason,chronometric:result.chronometric}];activeAttempt=null;
 }else throw Error('unknown-command');
 const state={ghostLedger:x.ghostLedger,monthlyLedger:x.monthlyLedger,history:x.history??s.history,activeAttempt};
 ck(active(),'interrupted');checkState(state,c.now);const next=await seal({schema:SCHEMA,simulationOnly:true,revision:old.revision+1,createdAt:c.now,previousDigest:old.digest,state});await verify(next,next.revision,old);
 const result=await atomic(db,old,next,{active,abortBeforeCommit});
 let session=null;
 if(runtime&&result.postWriteVerified&&result.head?.revision===next.revision){
  const closed=()=>({...runtime.interrupt(),status:'non-comparable',reason:'journal-no-longer-open',display:null});
  session=Object.freeze({
   async update(input){try{const current=await snapshot(db);if(!same(current?.state.activeAttempt,activeAttempt))return closed();return runtime.update(input)}catch{return closed()}},
   interrupt:()=>runtime.interrupt()
  });
 }
 return {...result,session};
}

export function dropFixture(name){ck(nameOK(name),'fixture-database-required');return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=ok;r.onerror=r.onblocked=()=>no(Error('delete-refused'))})}
export function publicSummary(x){return {schema:SCHEMA,generations:x?.revision===undefined?0:x.revision+1,attempts:x?.state?.history?.length??0,missingFitAttempts:x?.state?.history?.filter(h=>h.fitPresence==='missing').length??0,openAttempt:!!x?.state?.activeAttempt,simulationOnly:true,realDatabaseModified:false,privateValuesExported:false,activePrescription:false}}
