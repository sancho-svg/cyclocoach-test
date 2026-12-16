// R16A — independent prospective appointment register. No fabricated prior results.
// A declared historical reference is not a measured FTP or proof of a protocol.
import {emptyLedger,sixMonthsAfter} from '../banc-r14a-rendez-vous/appointments.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const date=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
export function emptyRegister(){return {schema:'R16A-appointment-register-v1',revision:0,events:[]}}
function replay(events){
 let ledger=emptyLedger(),historyStatus='unknown',last=-1;
 for(const e of events){
  ck(e&&Number.isSafeInteger(e.recordedAt)&&e.recordedAt>=0&&e.recordedAt>=last,'invalid-event-time');
  const today=localDay(e.recordedAt);
  ck(e.kind==='declare-history'&&e.explicit===true&&['no-known-assessment','declared-assessment','unknown'].includes(e.status),'invalid-event');
  ck(e.status==='declared-assessment'?date(e.date)&&e.date<=today&&['power-derived','reference-no-power'].includes(e.method):e.date===null&&e.method===null,'invalid-declaration');
  // Never silently erase a previously declared assessment. Corrections need
  // a separate reviewed workflow with preserved original evidence.
  ck(!ledger.lastAssessment||e.status==='declared-assessment'&&e.date>=ledger.lastAssessment.date&&(e.date!==ledger.lastAssessment.date||e.method===ledger.lastAssessment.kind),'assessment-regression');
  historyStatus=e.status;
  ledger=emptyLedger({historyVerified:false});
  // The R14A ledger remains unverified: user declarations are not FIT proof.
  // Keep the declared reference outside its lastAssessment field.
  if(e.status==='declared-assessment')ledger={...ledger,lastAssessment:null};
  last=e.recordedAt;
 }
 const current=events.at(-1),declared=current?.status==='declared-assessment'?{date:current.date,kind:current.method,source:'user-declared',verified:false}:null;
 return {ledger,historyStatus,declared};
}
export function validateRegister(r){
 ck(r?.schema==='R16A-appointment-register-v1'&&Number.isSafeInteger(r.revision)&&r.revision>=0&&Array.isArray(r.events)&&r.events.length===r.revision&&r.revision<=1200,'invalid-register');
 // Verify historical declarations independently of the unverified R14A ledger.
 let previous=null;
 for(const e of r.events){if(previous)ck(e.status==='declared-assessment'&&e.date>=previous.date&&(e.date!==previous.date||e.method===previous.method),'assessment-regression');if(e.status==='declared-assessment')previous=e}
 replay(r.events);return r;
}
export function declareHistory(r,{explicit,expectedRevision,status,date:day=null,method=null}={},now){
 validateRegister(r);ck(explicit===true&&expectedRevision===r.revision&&Number.isSafeInteger(now)&&now>=0&&r.revision<1200,'stale-or-unconfirmed');
 const event={kind:'declare-history',explicit:true,status,date:day,method,recordedAt:now};
 const prior=r.events.at(-1);ck(!prior||now>=prior.recordedAt,'clock-regressed');if(prior&&same({...prior,recordedAt:now},event))return r;
 return validateRegister({...r,revision:r.revision+1,events:[...r.events.map(e=>({...e})),event]});
}
export function reviewRegister(r,now){
 validateRegister(r);ck(Number.isSafeInteger(now)&&now>=0&&r.events.every(e=>e.recordedAt<=now),'clock-divergent');
 const x=replay(r.events),due=x.declared?sixMonthsAfter(x.declared.date):null;
 return {schema:'R16A-appointment-history-review-v1',...x,declaredReviewDate:due,declaredReviewDue:due===null?null:localDay(now)>=due,verifiedFTP:null,assessmentDueVerified:false,activePrescription:false,exerciseClearance:false,externalSettingsChanged:false};
}
export function publicSummary(x){return {schema:x.schema,historyDeclared:x.historyStatus!=='unknown',referenceDeclared:!!x.declared,verifiedFTPAvailable:false,assessmentDueVerified:false,activePrescription:false,privateValuesExported:false}}
