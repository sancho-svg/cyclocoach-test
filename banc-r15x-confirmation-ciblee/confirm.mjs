// R15X — additive, explicit recent-day confirmations; no bulk replacement.
// Existing unselected records (including stale confirmations) remain byte-identical.
import {assessCoverage} from '../banc-r15v-couverture/coverage.mjs';
import {checkLedger,emptyLedger,applySelection,reconcile,REAL} from '../banc-r10o-local-confirmations/ledger.mjs';
import {inspectExistingConfirmations} from '../banc-r15u-lecture-reelle/reader.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),copy=x=>JSON.parse(JSON.stringify(x));
export function confirmationPreview(calendar,now){
 const r=assessCoverage({calendar,now});
 return {schema:'R15X-confirmation-preview-v1',asOf:r.asOf,revision:calendar.ledger.revision,rows:r.rows.slice(-7).reverse().map(x=>({date:x.date,recordedSessions:x.recordedSessions,status:x.status,confirmed:x.confirmed,selectable:!x.confirmed,priority:x.priority})),confirmedDays:r.confirmedDays,unknownDays:r.unknownDays,selectedByDefault:[],automaticConfirmation:false,activePrescription:false};
}
export function addConfirmations(ledger,calendar,{explicit,expectedRevision,asOf,dates}={},now){
 checkLedger(ledger);
 ck(explicit===true&&same(ledger,calendar.ledger)&&expectedRevision===ledger.revision&&asOf===calendar.snapshot.asOf&&asOf===localDay(now)&&Array.isArray(dates)&&dates.length>=1&&dates.length<=7&&new Set(dates).size===dates.length,'confirmation-not-explicit-or-stale');
 const p=confirmationPreview(calendar,now);
 ck(dates.every(d=>p.rows.some(r=>r.date===d&&r.selectable)),'day-not-selectable');
 const valid=reconcile(ledger,calendar.snapshot).valid;
 const candidate=applySelection(ledger,calendar.snapshot,{expectedRevision,asOf,source:calendar.snapshot.source,dates:[...valid,...dates],attestation:'all-cycling-sessions-recorded-in-local-days'});
 const chosen=new Set(dates),old=new Map(ledger.records.map(r=>[r.date,copy(r)]));
 for(const r of candidate.records)if(chosen.has(r.date))old.set(r.date,copy(r));
 const next=checkLedger({...ledger,revision:ledger.revision+1,records:[...old.values()].sort((a,b)=>a.date.localeCompare(b.date))});
 ck(next.revision===candidate.revision&&dates.every(d=>reconcile(next,calendar.snapshot).valid.includes(d)),'confirmation-divergent');
 ck(ledger.records.every(r=>chosen.has(r.date)||same(r,next.records.find(q=>q.date===r.date))),'unselected-history-changed');
 return next;
}
function openExisting(){
 return new Promise((ok,no)=>{const r=indexedDB.open(REAL,1);let failed=false;
 r.onupgradeneeded=()=>{failed=true;r.transaction.abort();no(Error('Registre existant absent'))};
 r.onblocked=()=>{failed=true;no(Error('Registre occupé'))};r.onerror=()=>no(Error('Ouverture refusée'));
 r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)};
 });
}
function commitExisting(db,calendar,cmd,now,active,fixture=false){
 ck(fixture?/^cyclocoach-r15x-fixture-[A-Za-z0-9_-]{1,60}$/.test(db.name):db.name===REAL,'unexpected-database');
 return new Promise((ok,no)=>{const tx=db.transaction('ledger','readwrite'),st=tx.objectStore('ledger'),r=st.get('head');let next;
 tx.oncomplete=()=>ok(next);tx.onabort=tx.onerror=()=>no(Error('confirmation-aborted'));
 r.onsuccess=()=>{try{ck(active(),'interrupted');const old=checkLedger(r.result??emptyLedger());next=addConfirmations(old,calendar,cmd,now);ck(active(),'interrupted');st.put(next,'head')}catch{tx.abort()}};
 });
}
export async function confirmRecentLocal(calendar,cmd,{active=()=>true,progress=()=>{}}={}){
 ck(cmd?.explicit===true&&typeof navigator!=='undefined'&&navigator.onLine===false&&active(),'explicit-offline-confirmation-required');
 const now=Date.now(),guard=()=>active()&&!navigator.onLine&&localDay(Date.now())===localDay(now);
 // Re-read and compare source before any write. The original FIT collection remains read-only.
 const fresh=await inspectExistingConfirmations(now,{active:guard,progress});
 ck(guard()&&fresh.confirmationStorePresent===true&&same(fresh.snapshot,calendar.snapshot)&&same(fresh.ledger,calendar.ledger),'history-changed-reload');
 const expected=addConfirmations(fresh.ledger,fresh,cmd,now);
 let db,next;try{db=await openExisting();next=await commitExisting(db,fresh,cmd,now,guard)}finally{db?.close()}
 // A committed write is not reported as rolled back if verification fails afterwards.
 try{
  const verified=await inspectExistingConfirmations(Date.now(),{active:guard,progress});
  ck(guard()&&same(next,expected)&&same(verified.ledger,expected)&&same(verified.snapshot,fresh.snapshot),'post-write-context-changed');
  return {committed:true,postWriteVerified:true,calendar:verified,activePrescription:false};
 }catch{return {committed:true,postWriteVerified:false,calendar:null,activePrescription:false}}
}
export function publicSummary(p){return {schema:p.schema,confirmedDays:p.confirmedDays,unknownDays:p.unknownDays,recentSelectable:p.rows.filter(r=>r.selectable).length,automaticConfirmation:false,activePrescription:false,privateValuesExported:false}}

export function commitFixture(db,calendar,cmd,now,{active=()=>true}={}){return commitExisting(db,calendar,cmd,now,active,true)}
