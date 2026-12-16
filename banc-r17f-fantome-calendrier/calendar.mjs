// R17F — fixture-only special appointment arbitration. No real training activation.
import {previewAppointments,sixMonthsAfter} from '../banc-r14a-rendez-vous/appointments.mjs';
const DAY=86400000,ck=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const valid=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
export function threeMonthsAfter(d){ck(valid(d),'invalid-date');const [y,m,k]=d.split('-').map(Number),end=new Date(Date.UTC(y,m-1+4,0)).getUTCDate();return new Date(Date.UTC(y,m-1+3,Math.min(k,end))).toISOString().slice(0,10)}
export function emptyGhostHistory({historyKnown=false,firstTarget=null}={}){
 ck(typeof historyKnown==='boolean'&&(firstTarget===null||historyKnown&&valid(firstTarget)),'invalid-history');
 return {schema:'R17F-fixture-ghost-history-v1',historyKnown,firstTarget,attempts:[]};
}
function validate(h,today){
 ck(h?.schema==='R17F-fixture-ghost-history-v1'&&typeof h.historyKnown==='boolean'&&(h.firstTarget===null||h.historyKnown&&valid(h.firstTarget))&&Array.isArray(h.attempts)&&h.attempts.length<=1200,'invalid-history');
 let prev='';const ids=new Set();
 for(const a of h.attempts){
  ck(h.historyKnown&&valid(a.date)&&a.date<=today&&a.date.slice(0,7)>prev&&hex(a.activityId)&&!ids.has(a.attemptId)&&typeof a.attemptId==='string'&&a.attemptId.length>0&&['completed','interrupted','non-evaluable'].includes(a.state),'invalid-attempt');
  prev=a.date.slice(0,7);ids.add(a.attemptId);
 }
 return h.attempts.filter(a=>a.state==='completed').at(-1)??null;
}
export function previewGhostAppointment({mode,ledger,history,planning,context,today,assessmentReady=false,selection=null,conditions=null}={}){
 ck(mode==='simulation'&&valid(today),'simulation-required');
 const last=validate(history,today);
 const baseline=previewAppointments(ledger,planning,context,{today,expectedRevision:ledger.revision,assessmentReady});
 const ftp=ledger.lastAssessment?.date??null;
 const dueDate=last?sixMonthsAfter(last.date):history.historyKnown?(history.firstTarget??(ftp?threeMonthsAfter(ftp):null)):null;
 const due=dueDate===null?null:today>=dueDate;
 const month=today.slice(0,7),attempted=history.attempts.some(a=>a.date.slice(0,7)===month);
 const slot=baseline.rows.find(r=>r.appointment?.kind==='guided');
 let reason=null;
 if(!history.historyKnown||due===null)reason='ghost-history-unknown';
 else if(!due)reason='not-due';
 else if(attempted)reason='already-attempted';
 else if(baseline.summary.ftpDue!==false)reason='ftp-priority-or-history-unknown';
 else if(!slot)reason=baseline.summary.reason??'no-guided-slot';
 else if(ftp&&Date.parse(slot.date)-Date.parse(ftp)<30*DAY)reason='recent-assessment-protection';
 else if(baseline.summary.ftpDueDate&&Date.parse(baseline.summary.ftpDueDate)-Date.parse(slot.date)<30*DAY)reason='upcoming-assessment-protection';
 else if(selection?.schema!=='R17D-selection-v1'||selection.simulation!==true||selection.status!=='fixture-candidate'||!hex(selection.candidate?.id))reason='reference-not-qualified';
 else if(conditions?.source!=='simulation-fixture'||conditions.date!==slot.date||conditions.activityId!==selection.candidate.id||conditions.routeQualified!==true||conditions.weatherComparable!==true||conditions.recoveryReviewed!==true)reason='conditions-not-qualified';
 const chosen=!reason?slot.date:null;
 // Preserve the actual input ledger; ghost is only a counterfactual substitution in this preview.
 return {schema:'R17F-ghost-calendar-v1',rows:baseline.rows.map(r=>({...r,appointment:chosen===r.date?{kind:'ghost',origin:'coach',replacesOrdinarySlot:true,replacesMonthlyGuided:true,requiresDayReview:true,referenceId:selection.candidate.id,protocol:null}:r.appointment})),summary:{ghostDue:due,ghostDueDate:dueDate,ghostDeferred:due===true&&!chosen,reason,appointment:chosen?'ghost':baseline.summary.appointment,ftpDue:baseline.summary.ftpDue,additionalSlots:0,plannedSlots:baseline.summary.plannedSlots,activePrescription:false,exerciseClearance:false,requiresDayReview:true,simulation:true},historyModified:false,ledgerModified:false,readyForRealExecution:false};
}
export function publicSummary(r){return {schema:r.schema,ghostDue:r.summary.ghostDue,appointment:r.summary.appointment,reason:r.summary.reason,additionalSlots:0,activePrescription:false,simulation:true,privateValuesExported:false}}
