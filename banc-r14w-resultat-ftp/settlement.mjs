// R14W — bind the result to the started recurring appointment.
// Returns a proposed new register, never a storage transaction or live update.
import {evaluateAssessment} from '../banc-r14t-evaluation-ftp/assessment.mjs';
import {recordOutcome,sixMonthsAfter} from '../banc-r14a-rendez-vous/appointments.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const EPOCH=631065600000;
export function settleAssessment({mode,ledger,history,expectedRevision,binding,assessment,now}={}){
 ck(mode==='simulation'&&Number.isSafeInteger(now)&&now>=0&&ledger?.schema==='R14A-appointments-v1'&&ledger.revision===expectedRevision&&Array.isArray(history)&&history.length<=1200,'invalid-settlement');
 ck(binding?.source==='simulation-fixture'&&binding.ledgerRevision===expectedRevision&&token(binding.planId)&&token(binding.activityId)&&['power-20','road-reference'].includes(binding.method),'invalid-binding');
 const p=assessment?.plan,m=assessment?.messages;
 ck(assessment?.mode==='simulation'&&p?.id===binding.planId&&p.activityId===binding.activityId&&p.method===binding.method&&p.startOffsetS===binding.startOffsetS&&p.durationS===binding.durationS&&Array.isArray(m)&&m.length<=200000,'assessment-binding-divergent');
 const sessions=m.filter(x=>x.global===18);
 ck(sessions.length===1&&Number.isSafeInteger(sessions[0].fields[2])&&Number.isFinite(sessions[0].fields[7])&&sessions[0].fields[7]>0,'invalid-session-time');
 const startedAt=EPOCH+sessions[0].fields[2]*1000,endedAt=startedAt+sessions[0].fields[7];
 ck(Number.isSafeInteger(startedAt)&&Number.isSafeInteger(endedAt)&&startedAt>=0&&endedAt<=now,'future-or-invalid-session');
 const day=localDay(startedAt),month=day.slice(0,7);
 ck(binding.date===day&&binding.month===month&&ledger.months.some(r=>r.month===month&&r.date===day&&r.kind==='ftp-review'&&r.state==='started'),'appointment-not-started-on-date');
 const used=new Set(),ids=new Set(),months=new Set();
 for(const h of history){
  const noFit=h?.activityId===null&&h.fitAttached===false&&['interrupted','non-evaluable'].includes(h.state)&&h.result===null;
  ck((noFit||token(h?.activityId)&&h.fitAttached!==false&&!used.has(h.activityId))&&token(h.planId)&&typeof h.month==='string'&&!ids.has(h.planId)&&!months.has(h.month)&&h.month<month,'invalid-history');
  const r=ledger.months.find(x=>x.month===h.month);
  ck(r?.kind==='ftp-review'&&['completed','interrupted','non-evaluable'].includes(r.state)&&r.state===h.state&&r.result===h.result,'history-ledger-divergent');
  if(!noFit)used.add(h.activityId);ids.add(h.planId);months.add(h.month);
 }
 ck(!used.has(binding.activityId)&&!ids.has(binding.planId),'reused-assessment');
 // Imported legacy assessment dates may exist without a local attempt record.
 // Every terminal attempt recorded in this ledger, however, must be matched.
 ck(ledger.months.filter(r=>r.kind==='ftp-review'&&r.month<month&&['completed','interrupted','non-evaluable'].includes(r.state)).every(r=>months.has(r.month)),'incomplete-local-attempt-history');
 const result=evaluateAssessment(assessment);
 const interrupted=assessment.outcome?.interrupted===true||assessment.outcome?.safetyEvent===true;
 const action=result.status==='evaluated'?'complete':interrupted?'interrupt':'invalidate';
 const next=recordOutcome(ledger,{expectedRevision,month,date:day,action,result:result.ledgerResult,reason:action==='complete'?null:interrupted?'unsafe':'invalid-test'});
 const row=next.months.find(r=>r.month===month);
 const entry={month,activityId:binding.activityId,planId:binding.planId,method:binding.method,state:row.state,result:row.result};
 return {ledger:next,history:[...history.map(x=>({...x})),entry],assessment:result,summary:{schema:'R14W-settlement-preview-v1',status:row.state,nextReviewDate:next.lastAssessment?sixMonthsAfter(next.lastAssessment.date):null,reviewDateUpdated:action==='complete',simulation:true,persisted:false,activePrescription:false,externalSettingsChanged:false}};
}
export function publicSummary(x){return {schema:x.summary.schema,status:x.summary.status,reviewDateUpdated:x.summary.reviewDateUpdated,simulation:true,persisted:false,personalValuesExported:false}}
