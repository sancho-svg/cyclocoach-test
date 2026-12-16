// R16D — replayable lifecycle of guided appointments and FTP evaluations.
// Isolated simulation only. No declared history is treated as verified evidence.
import {emptyLedger,previewAppointments,recordOutcome} from '../banc-r14a-rendez-vous/appointments.mjs';
import {settleAssessment} from '../banc-r14w-resultat-ftp/settlement.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},copy=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const instant=x=>Number.isSafeInteger(x)&&x>=0&&x<=8640000000000000;
const EPOCH=631065600000,LIMIT=12*1024*1024;
export function emptyLifecycle(){return {schema:'R16D-fixture-lifecycle-v1',simulation:true,revision:0,events:[]}}
function apply(s,e){
 ck(e?.mode==='simulation'&&instant(e.now)&&e.now>=s.lastTime,'invalid-event-time');
 const today=localDay(e.now),month=today.slice(0,7),ledger=s.ledger;
 if(e.action==='preview'){
  ck(!s.started,'attempt-in-progress');
  const r=previewAppointments(ledger,e.planning,e.context,{today,expectedRevision:ledger.revision,assessmentReady:e.assessmentReady===true});
  s.ledger=r.ledger;
 }else if(e.action==='start'){
  ck(!s.started&&token(e.planId)&&!s.attempts.some(r=>r.planId===e.planId),'invalid-start');
  const r=ledger.months.find(x=>x.month===month);
  ck(r?.state==='planned'&&r.date===today,'not-planned-today');
  if(r.kind==='ftp-review')ck(['power-20','road-reference'].includes(e.method)&&Number.isSafeInteger(e.startOffsetS)&&e.startOffsetS>=600&&e.durationS===1200,'invalid-assessment-format');
  else ck(e.method===null&&e.startOffsetS===null&&e.durationS===null,'guided-method-mismatch');
  s.ledger=recordOutcome(ledger,{expectedRevision:ledger.revision,month,date:today,action:'start'});
  s.started={month,date:today,kind:r.kind,planId:e.planId,method:e.method,startOffsetS:e.startOffsetS,durationS:e.durationS,startedAt:e.now};
 }else if(e.action==='settle-ftp'){
  const p=s.started,a=e.assessment,b=e.binding;
  ck(p?.kind==='ftp-review'&&b?.planId===p.planId&&b.method===p.method&&b.startOffsetS===p.startOffsetS&&b.durationS===p.durationS&&b.month===p.month&&b.date===p.date,'start-binding-divergent');
  ck(token(b.activityId)&&!s.attempts.some(r=>r.activityId===b.activityId),'activity-reused');
  const session=a?.messages?.find(x=>x.global===18);
  ck(session&&instant(EPOCH+session.fields[2]*1000)&&EPOCH+session.fields[2]*1000>=p.startedAt,'activity-before-start');
  const r=settleAssessment({mode:'simulation',ledger,history:s.ftpHistory,expectedRevision:ledger.revision,binding:{...b,ledgerRevision:ledger.revision},assessment:a,now:e.now});
  s.ledger=r.ledger;s.ftpHistory=r.history;
  s.attempts.push({kind:p.kind,planId:p.planId,activityId:b.activityId,month:p.month,state:r.summary.status,method:p.method,ftpWatts:r.assessment.ftpWatts,reference:r.assessment.reference,reviewDateUpdated:r.summary.reviewDateUpdated});
  s.started=null;
 }else if(e.action==='abort-attempt'){
  const p=s.started;
  ck(p&&e.explicit===true&&e.planId===p.planId&&e.now>=p.startedAt&&['manual-stop','health-warning','browser-interruption','equipment-failure','missing-fit'].includes(e.reasonCode),'invalid-abort');
  const action=e.reasonCode==='missing-fit'?'invalidate':'interrupt',reason=e.reasonCode==='health-warning'?'unwell':action==='invalidate'?'invalid-test':'unsafe';
  s.ledger=recordOutcome(ledger,{expectedRevision:ledger.revision,month:p.month,date:p.date,action,reason});
  const row=s.ledger.months.find(r=>r.month===p.month);
  s.attempts.push({kind:p.kind,planId:p.planId,activityId:null,month:p.month,state:row.state,method:p.method,ftpWatts:null,reference:null,reviewDateUpdated:false,reasonCode:e.reasonCode,fitAttached:false});
  if(p.kind==='ftp-review')s.ftpHistory.push({month:p.month,activityId:null,planId:p.planId,method:p.method,state:row.state,result:null,fitAttached:false});
  s.started=null;
 }else if(e.action==='settle-guided'){
  const p=s.started,b=e.evidence;
  ck(p?.kind==='guided'&&b?.source==='simulation-fixture'&&b.planId===p.planId&&token(b.activityId)&&!s.attempts.some(r=>r.activityId===b.activityId)&&instant(b.endedAt)&&b.endedAt>p.startedAt&&b.endedAt<=e.now,'guided-evidence-divergent');
  ck(['complete','interrupt','invalidate'].includes(e.outcome),'invalid-guided-outcome');
  if(e.outcome==='complete')ck(b.phaseHistoryVerified===true&&b.completed===true&&b.interrupted===false&&b.safetyEvent===false,'guided-completion-unqualified');
  s.ledger=recordOutcome(ledger,{expectedRevision:ledger.revision,month:p.month,date:p.date,action:e.outcome,reason:e.outcome==='complete'?null:e.outcome==='interrupt'?'unsafe':'invalid-test'});
  const row=s.ledger.months.find(r=>r.month===p.month);
  s.attempts.push({kind:p.kind,planId:p.planId,activityId:b.activityId,month:p.month,state:row.state,method:null,ftpWatts:null,reference:null,reviewDateUpdated:false});s.started=null;
 }else throw Error('unknown-action');
 s.lastTime=e.now;return s;
}
export function replayLifecycle(r){
 ck(r?.schema==='R16D-fixture-lifecycle-v1'&&r.simulation===true&&Number.isSafeInteger(r.revision)&&r.revision>=0&&Array.isArray(r.events)&&r.events.length===r.revision&&r.revision<=96&&JSON.stringify(r).length<=LIMIT,'invalid-register');
 // Explicit fixture baseline only; never initialize real history as verified.
 let s={ledger:emptyLedger({historyVerified:true}),attempts:[],ftpHistory:[],started:null,lastTime:-1};
 for(const e of r.events)apply(s,e);
 return {...s,simulation:true,activePrescription:false,sourceAuthenticityProven:false,externalSettingsChanged:false};
}
export function appendLifecycle(r,{expectedRevision,event}={}){
 replayLifecycle(r);ck(expectedRevision===r.revision&&r.revision<96,'stale-revision');
 const next={...copy(r),revision:r.revision+1,events:[...copy(r.events),copy(event)]};
 replayLifecycle(next);return next;
}
export function publicSummary(r){const s=replayLifecycle(r);return {schema:r.schema,revision:r.revision,attempts:s.attempts.length,completed:s.attempts.filter(x=>x.state==='completed').length,interrupted:s.attempts.filter(x=>x.state==='interrupted').length,nonEvaluable:s.attempts.filter(x=>x.state==='non-evaluable').length,simulation:true,activePrescription:false,privateValuesExported:false,sourceAuthenticityProven:false}}
