// R15F — local immutable preview generations, isolated simulation only.
import {previewSpecialAwareCalendar} from '../banc-r15d-repos-rendezvous/special.mjs';
import {calendarView} from '../banc-r15e-calendrier-explicable/view.mjs';
import {emptyLedger} from '../banc-r14a-rendez-vous/appointments.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},copy=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const SCHEMA='R15F-calendar-generations-v1';
const PREFIX='cyclocoach-r15f-fixture-';
const terminal=new Set(['started','completed','interrupted','non-evaluable']);
const validName=n=>ck(typeof n==='string'&&/^cyclocoach-r15f-fixture-[A-Za-z0-9_-]{1,80}$/.test(n),'fixture-database-required');
export function emptyRegister({ledger=emptyLedger()}={}){
 return {schema:SCHEMA,revision:0,initialLedger:copy(ledger),generations:[],simulation:true};
}
export function validateRegister(x){
 ck(x?.schema===SCHEMA&&x.simulation===true&&Number.isSafeInteger(x.revision)&&x.revision>=0&&Array.isArray(x.generations)&&x.generations.length===x.revision&&x.revision<=512&&x.initialLedger?.schema==='R14A-appointments-v1','invalid-register');
 let ledger=x.initialLedger,last=-1;
 for(const [i,g] of x.generations.entries()){
  ck(g.revision===i+1&&Number.isSafeInteger(g.createdAt)&&g.createdAt>=0&&g.createdAt>last&&g.asOf===localDay(g.createdAt)&&g.view?.schema==='R15E-calendar-view-v1'&&g.view.asOf===g.asOf&&g.view.simulation===true&&g.view.activePrescription===false&&g.view.exerciseClearance===false&&g.view.persisted===false&&Array.isArray(g.view.rows)&&g.view.rows.length<=14&&g.ledger?.schema==='R14A-appointments-v1'&&g.ledger.revision>=ledger.revision&&g.ledger.revision<=ledger.revision+1,'invalid-generation');
  for(const row of ledger.months)if(terminal.has(row.state)||row.month<g.asOf.slice(0,7))ck(same(row,g.ledger.months.find(r=>r.month===row.month)),'immutable-appointment');
  ck(same(ledger.lastAssessment,g.ledger.lastAssessment)&&ledger.historyVerified===g.ledger.historyVerified,'assessment-history-changed');
  ledger=g.ledger;last=g.createdAt;
 }
 return x;
}
export function latestLedger(x){validateRegister(x);return copy(x.generations.at(-1)?.ledger??x.initialLedger)}
export function savePreview(x,{mode,input,expectedRevision,now}={}){
 validateRegister(x);ck(mode==='simulation'&&input?.mode==='simulation'&&x.revision===expectedRevision&&Number.isSafeInteger(now)&&now>=0&&input.now===now,'stale-revision-or-time');
 const prev=x.generations.at(-1),ledger=latestLedger(x);
 ck(!prev||now>=prev.createdAt,'clock-regressed');
 ck(same(input.ledger,ledger),'appointment-register-divergent');
 const p=previewSpecialAwareCalendar({...input,ledger}),view=calendarView(p,localDay(now));
 if(prev&&same(prev.view,view)&&same(prev.ledger,p.ledger))return x;
 ck(!prev||now>prev.createdAt,'timestamp-already-used');
 ck(x.revision<512,'generation-limit-reached-no-overwrite');
 const next={...copy(x),revision:x.revision+1,generations:[...copy(x.generations),{revision:x.revision+1,createdAt:now,asOf:localDay(now),ledger:copy(p.ledger),view:copy(view)}]};
 return validateRegister(next);
}
export function openFixture(name){validName(name);return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>r.result.createObjectStore('calendar');r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();if(failed)db.close();else ok(db)};r.onerror=()=>no(Error('open-failed'));r.onblocked=()=>{failed=true;no(Error('blocked'))}})}
export function readFixture(db){validName(db.name);return new Promise((ok,no)=>{const tx=db.transaction('calendar','readonly'),r=tx.objectStore('calendar').get('head');let result;r.onsuccess=()=>{try{result=validateRegister(r.result??emptyRegister())}catch{tx.abort()}};tx.oncomplete=()=>ok(result);tx.onabort=tx.onerror=()=>no(Error('read-failed'))})}
export function writeFixture(db,cmd,{active=()=>true,initializeLedger=null}={}){
 validName(db.name);const c=structuredClone(cmd),initial=initializeLedger===null?null:copy(initializeLedger);
 return new Promise((ok,no)=>{const tx=db.transaction('calendar','readwrite'),st=tx.objectStore('calendar'),r=st.get('head');let result;
 tx.oncomplete=()=>ok(result);tx.onabort=tx.onerror=()=>no(Error('transaction-aborted'));
 r.onsuccess=()=>{try{ck(active(),'interrupted');const old=r.result??emptyRegister(initial===null?{}:{ledger:initial});ck(r.result===undefined||initial===null,'already-initialized');result=savePreview(old,c);ck(active(),'interrupted');if(result!==old||r.result===undefined)st.put(result,'head');}catch{try{tx.abort()}catch{}}};
 });
}
export function dropFixture(name){validName(name);return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('delete-failed'))})}
export function publicSummary(x){validateRegister(x);return {schema:SCHEMA,generations:x.revision,simulation:true,privateDatesExported:false,privateDecisionsExported:false,activePrescription:false,realDatabaseModified:false}}
