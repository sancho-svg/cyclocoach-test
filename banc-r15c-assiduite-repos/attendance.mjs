// R15C — attendance ledger: prescribed rest is not a missed workout.
// No rating of recovery, no adherence score on unqualified evidence.
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const DAY=86400000,ck=(v,m)=>{if(!v)throw Error(m)},token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const day=s=>{ck(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'invalid-date');const t=Date.parse(s+'T00:00:00Z');ck(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s,'invalid-date');return t/DAY};
const decisions=['workout','active-recovery','coach-rest','not-selected','unavailable','deferred','review-required'];
const outcomes=['completed','partial','not-completed'];
export function reviewAttendance({mode,trend,decisions:plans=[],outcomes:results=[],now}={}){
 ck(mode==='simulation'&&Array.isArray(plans)&&plans.length<=42&&Array.isArray(results)&&results.length<=42,'invalid-input');
 const today=day(localDay(now));ck(trend?.schema==='R10N-local-trends-v1'&&trend.cyclingOnly===true&&trend.imputed===false&&Array.isArray(trend.rows)&&trend.rows.length===43&&trend.rows.every((r,i)=>day(r.date)===today-42+i&&typeof r.closed==='boolean'&&Number.isSafeInteger(r.recordedSessions)&&r.recordedSessions>=0)&&!trend.rows[42].closed,'calendar-unqualified');
 const by=new Map(),ids=new Set(),used=new Set();
 for(const p of plans){
  const n=day(p?.date);ck(n>=today-42&&n<today&&p.source==='simulation-fixture'&&token(p.planId)&&!ids.has(p.planId)&&!by.has(p.date)&&decisions.includes(p.kind)&&p.effectiveBeforeActivity===true,'invalid-day-decision');
  ck(typeof p.finalized==='boolean','invalid-finalization');
  ids.add(p.planId);by.set(p.date,p);
 }
 const matched=new Map();
 for(const r of results){
  const p=by.get(r?.date);
  ck(p&&p.finalized&&['workout','active-recovery'].includes(p.kind)&&r.source==='simulation-fixture'&&r.planId===p.planId&&!matched.has(r.date)&&outcomes.includes(r.state)&&r.associationVerified===true,'unqualified-outcome');
  if(r.state==='not-completed')ck(r.activityId===null,'invalid-missed-activity');
  else{ck(token(r.activityId)&&!used.has(r.activityId),'duplicate-activity');used.add(r.activityId)}
  matched.set(r.date,r);
 }
 const counters={restRecommended:0,restWithNoCyclingConfirmed:0,cyclingOnRestDay:0,restUnverified:0,workoutCompleted:0,workoutPartial:0,workoutNotCompleted:0,workoutUnverified:0,activeRecoveryCompleted:0,activeRecoveryPartial:0,activeRecoveryNotCompleted:0,activeRecoveryUnverified:0,notSelected:0,unavailable:0,deferred:0,reviewRequired:0,provisional:0};
 const rows=[];
 for(const p of [...plans].sort((a,b)=>a.date.localeCompare(b.date))){
  const h=trend.rows[day(p.date)-today+42],r=matched.get(p.date);
  let status;
  if(!p.finalized){counters.provisional++;status='provisional-not-rated'}
  else if(p.kind==='coach-rest'){
   counters.restRecommended++;
   if(h.recordedSessions>0){counters.cyclingOnRestDay++;status='cycling-recorded-review-load'}
   else if(h.closed){counters.restWithNoCyclingConfirmed++;status='no-cycling-confirmed'}
   else{counters.restUnverified++;status='rest-not-verified'}
  }else if(['workout','active-recovery'].includes(p.kind)){
   const prefix=p.kind==='workout'?'workout':'activeRecovery';
   if(r&&r.state!=='not-completed'&&h.recordedSessions>0){status=r.state;counters[prefix+(r.state==='completed'?'Completed':'Partial')]++}
   else if(r?.state==='not-completed'&&h.closed&&h.recordedSessions===0){status='not-completed';counters[prefix+'NotCompleted']++}
   else{status='unverified';counters[prefix+'Unverified']++}
  }else{const k={'not-selected':'notSelected',unavailable:'unavailable',deferred:'deferred','review-required':'reviewRequired'}[p.kind];counters[k]++;status='not-rated'}
  rows.push({date:p.date,kind:p.kind,status,countsAsMissedWorkout:p.kind==='workout'&&status==='not-completed',physiologicalRestProven:false});
 }
 return {schema:'R15C-attendance-review-v1',rows,counters,eligibleWorkoutOutcomes:counters.workoutCompleted+counters.workoutPartial+counters.workoutNotCompleted,restCountedAsMissed:false,activeRecoveryIsRest:false,simulation:true,activePrescription:false,score:null,recoveryEstimated:false,otherActivitiesKnown:false,persisted:false};
}
export function publicSummary(r){return {schema:r.schema,reviewedDays:r.rows.length,simulation:true,privateDatesExported:false,privateOutcomesExported:false,restCountedAsMissed:false,scoreCalculated:false}}
