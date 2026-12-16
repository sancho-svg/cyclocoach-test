// GHOST-01: no extra training slot. Pure simulation; both ledgers are returned together.
import {previewAppointments,recordOutcome,sixMonthsAfter} from '../banc-r14a-rendez-vous/appointments.mjs';
const ck=(b,m)=>{if(!b)throw Error(m)},copy=x=>JSON.parse(JSON.stringify(x));
const day=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(Date.parse(d+'T00:00:00Z')).toISOString().slice(0,10)===d;
const month=d=>d.slice(0,7),key=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
const terminal=['completed','interrupted','non-evaluable'],states=['planned','deferred','started',...terminal];
const reasons=['history-unknown','not-due','ftp-priority','spacing-preference','readiness-review','no-slot','no-reference','ordinary-month-already-attempted','unresolved-attempt','user-unavailable','unsafe','invalid-test','rescheduled'];
function threeAfter(d){ck(day(d),'invalid-date');const [y,m,k]=d.split('-').map(Number),end=new Date(Date.UTC(y,m-1+4,0)).getUTCDate();return new Date(Date.UTC(y,m-1+3,Math.min(k,end))).toISOString().slice(0,10)}
function validate(l){
 ck(l?.schema==='R18U-ghost-calendar-v1'&&Number.isSafeInteger(l.revision)&&l.revision>=0&&typeof l.historyVerified==='boolean'&&Array.isArray(l.months)&&l.months.length<=1200,'invalid-ghost-ledger');
 ck(l.lastCompleted===null||l.historyVerified&&day(l.lastCompleted),'invalid-last-ghost');
 let prev='';for(const r of l.months){
  ck(day(r.month+'-01')&&r.month>prev&&states.includes(r.state),'invalid-ghost-record');prev=r.month;
  ck(r.state==='deferred'?r.date===null&&r.referenceKey===null&&reasons.includes(r.reason):day(r.date)&&month(r.date)===r.month&&key(r.referenceKey),'invalid-ghost-slot');
  ck(r.state==='deferred'||r.state==='interrupted'||r.state==='non-evaluable'?reasons.includes(r.reason):r.reason===null,'invalid-ghost-reason');
 }
 ck(l.months.filter(r=>r.state==='started').length<=1,'multiple-ghosts-started');
 const completed=l.months.filter(r=>r.state==='completed').at(-1);ck(!completed||l.historyVerified&&l.lastCompleted>=completed.date,'last-completed-divergent');
 return l;
}
export function emptyGhostLedger({historyVerified=false,lastCompleted=null}={}){return validate({schema:'R18U-ghost-calendar-v1',revision:0,historyVerified,lastCompleted,months:[]})}
function replace(l,r){const old=l.months.find(x=>x.month===r.month);if(JSON.stringify(old)===JSON.stringify(r))return copy(l);return validate({...copy(l),revision:l.revision+1,months:l.months.filter(x=>x.month!==r.month).concat(r).sort((a,b)=>a.month.localeCompare(b.month))})}
function coupled(g,m){
 for(const r of g.months.filter(x=>x.state==='started'||terminal.includes(x.state))){
  const p=m.months.find(x=>x.month===r.month);
  ck(p?.kind==='guided'&&p.date===r.date&&p.state===r.state,'monthly-ghost-ledger-divergent');
 }
}
function select(refs,today){
 ck(Array.isArray(refs)&&refs.length<=200,'invalid-reference-list');
 const ids=new Set();
 const ready=refs.filter(r=>{
  ck(key(r?.referenceKey)&&!ids.has(r.referenceKey)&&day(r.date)&&r.date<=today,'invalid-reference-identity');ids.add(r.referenceKey);
  return r.simulationFixture===true&&r.referenceApproved===false&&r.originalIntegrity===true&&r.exactWholeTrace===true&&r.elapsedQualified===true&&r.routeFeasible===true&&r.trainingAppropriate===true&&r.weatherReviewed===true&&r.safetyReviewed===true&&r.offlinePrepared===true&&r.coachReviewed===true&&['no-long-pause','qualified-long-pause'].includes(r.pauseClass)&&Number.isSafeInteger(r.preference)&&r.preference>=0;
 });
 ready.sort((a,b)=>(a.pauseClass==='no-long-pause'?0:1)-(b.pauseClass==='no-long-pause'?0:1)||a.preference-b.preference||b.date.localeCompare(a.date)||a.referenceKey.localeCompare(b.referenceKey));
 return ready[0]??null;
}
export function previewGhostAppointments({mode,ghostLedger,monthlyLedger,planning,context,today,expectedGhostRevision,expectedMonthlyRevision,assessmentReady=false,spacingReviewed=false,references=[]}={}){
 ck(mode==='simulation'&&day(today)&&typeof spacingReviewed==='boolean','simulation-required');validate(ghostLedger);
 ck(expectedGhostRevision===ghostLedger.revision&&expectedMonthlyRevision===monthlyLedger?.revision,'stale-revision');
 ck(!ghostLedger.lastCompleted||ghostLedger.lastCompleted<=today,'future-ghost');ck(ghostLedger.months.every(r=>r.month<=month(today)),'future-ghost-ledger');
 const base=previewAppointments(monthlyLedger,planning,context,{today,expectedRevision:expectedMonthlyRevision,assessmentReady});coupled(ghostLedger,monthlyLedger);
 const chosenRef=select(references,today);
 const ftpLast=monthlyLedger.lastAssessment?.date??null,anchor=ghostLedger.lastCompleted?sixMonthsAfter(ghostLedger.lastCompleted):ftpLast?threeAfter(ftpLast):null;
 const idealAfterFtp=ftpLast?threeAfter(ftpLast):null;
 const due=ghostLedger.historyVerified&&monthlyLedger.historyVerified&&anchor!==null?today>=anchor:null;
 const m=month(today),prior=ghostLedger.months.find(r=>r.month===m),ongoing=ghostLedger.months.find(r=>r.state==='started');
 let reason=null,ghost=copy(ghostLedger),chosen=null,rows=base.rows;
 if(ongoing){reason='unresolved-attempt';rows=planning.rows.map(r=>({...r,appointment:null}));}
 else if(prior&&terminal.includes(prior.state))reason='ordinary-month-already-attempted';
 else if(due===null)reason='history-unknown';
 else if(!due)reason='not-due';
 else if(base.summary.appointment==='ftp-review'||base.summary.ftpDue===true&&assessmentReady)reason='ftp-priority';
 else if(context.caution!=='no-reported-alert')reason='readiness-review';
 else if(idealAfterFtp&&today<idealAfterFtp&&!spacingReviewed)reason='spacing-preference';
 else if(base.summary.reason==='already-attempted')reason='ordinary-month-already-attempted';
 else if(!base.summary.appointment)reason='no-slot';
 else if(!chosenRef)reason='no-reference';
 else{
  const slot=base.rows.find(r=>r.appointment?.kind==='guided');ck(slot&&slot.slot==='candidate'&&slot.requiresDayReview===true,'invalid-monthly-slot');
  chosen={month:m,state:'planned',date:slot.date,referenceKey:chosenRef.referenceKey,reason:null};
  ghost=replace(ghostLedger,chosen);
  rows=base.rows.map(r=>r===slot?{...r,appointment:{kind:'ghost-review',origin:'coach',replacesOrdinarySlot:true,requiresDayReview:true,referenceKey:chosenRef.referenceKey,protocol:null,simulationOnly:true}}:r);
 }
 if(!chosen&&!ongoing&&!(prior&&terminal.includes(prior.state))&&(due===true||prior?.state==='planned'))ghost=replace(ghostLedger,{month:m,state:'deferred',date:null,referenceKey:null,reason});
 ck(rows.length===planning.rows.length&&rows.every((r,i)=>r.slot===planning.rows[i].slot&&r.date===planning.rows[i].date&&r.minutes===planning.rows[i].minutes)&&rows.filter(r=>r.appointment).length<=1,'planning-divergent');
 return {ghostLedger:ghost,monthlyLedger:ongoing?copy(monthlyLedger):base.ledger,rows,summary:{ghostDue:due,reason,appointment:chosen?'ghost-review':ongoing?null:base.summary.appointment,additionalSlots:0,plannedSlots:base.summary.plannedSlots,simulationOnly:true,persisted:false,activePrescription:false,referenceApproved:false,exerciseClearance:false,datesExported:false}};
}
export function transitionGhost({mode,ghostLedger,monthlyLedger,expectedGhostRevision,expectedMonthlyRevision,date,action,referenceKey,reason=null,dayReview=false,comparable=false}={}){
 ck(mode==='simulation'&&day(date)&&key(referenceKey),'simulation-required');validate(ghostLedger);ck(ghostLedger.revision===expectedGhostRevision&&monthlyLedger.revision===expectedMonthlyRevision,'stale-revision');coupled(ghostLedger,monthlyLedger);
 const r=ghostLedger.months.find(x=>x.month===month(date)),p=monthlyLedger.months.find(x=>x.month===month(date));
 ck(r?.referenceKey===referenceKey&&r.date===date&&p?.kind==='guided'&&p.date===date&&p.state===r.state,'coupled-slot-required');
 let next,baseAction=action,baseReason=reason;
 if(action==='start'){ck(r.state==='planned'&&reason===null&&dayReview===true&&!ghostLedger.months.some(x=>x.state==='started'),'day-review-required');next={...r,state:'started'}}
 else if(action==='defer'){ck(r.state==='planned'&&reasons.includes(reason),'cannot-defer');next={...r,state:'deferred',date:null,referenceKey:null,reason};baseAction=null}
 else if(action==='complete'){ck(r.state==='started'&&comparable===true&&reason===null&&(!ghostLedger.lastCompleted||date>=ghostLedger.lastCompleted),'no-comparable-result');next={...r,state:'completed'}}
 else if(action==='interrupt'||action==='invalidate'){ck(r.state==='started'&&['unsafe','invalid-test','user-unavailable'].includes(reason),'invalid-interruption');next={...r,state:action==='interrupt'?'interrupted':'non-evaluable',reason}}
 else throw Error('unknown-action');
 const monthly=baseAction?recordOutcome(monthlyLedger,{expectedRevision:expectedMonthlyRevision,month:r.month,date,action:baseAction,reason:baseReason}):copy(monthlyLedger);
 let ghost=replace(next.state==='completed'?{...ghostLedger,historyVerified:true,lastCompleted:date}:ghostLedger,next);
 coupled(ghost,monthly);
 return {ghostLedger:ghost,monthlyLedger:monthly,simulationOnly:true,persisted:false,activePrescription:false,referenceApproved:false};
}
