// R15M — prospective immutable budget snapshots and closed-day comparison.
// Simulation only; no persistent clock/provenance proof and no real prescriptions.
import {deriveGuidedForecast} from '../banc-r15i-budget-guide/budget.mjs';
import {previewOrdinaryBudget} from '../banc-r15k-budget-ordinaire/budget.mjs';
import {reviewOrdinaryCalendar} from '../banc-r15l-boucle-calendrier/calendar.mjs';
import {reviewExecutedLoad} from '../banc-r15a-charge-executee/executed.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},finite=x=>Number.isFinite(x)&&x>=0;
const day=s=>{ck(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'invalid-day');const n=Date.parse(s+'T00:00:00Z');ck(Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s,'invalid-day');return n/86400000};
const instant=x=>Number.isSafeInteger(x)&&x>=0&&x<=8640000000000000;
const token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
export function emptyJournal(){return Object.freeze({schema:'R15M-simulated-plan-journal-v1',revision:0,records:Object.freeze([])})}
function validate(j){
 ck(j?.schema==='R15M-simulated-plan-journal-v1'&&Number.isSafeInteger(j.revision)&&j.revision>=0&&Array.isArray(j.records)&&j.records.length===j.revision&&j.records.length<=366,'invalid-journal');
 const dates=new Set(),ids=new Set();let last=-1;
 for(const r of j.records){
  ck(r?.source==='simulation-fixture'&&r.basis==='heart-reserve-equivalent-minutes-per-day'&&token(r.planId)&&['guided','ordinary'].includes(r.kind)&&['easy','moderate','demanding'].includes(r.intensity)&&finite(r.upper)&&r.upper>0&&r.upper<=1440&&instant(r.recordedAt)&&r.recordedAt>=last,'invalid-record');
  ck(day(r.date)>=day(localDay(r.recordedAt))&&r.recordedBeforeDay===(localDay(r.recordedAt)<r.date)&&!dates.has(r.date)&&!ids.has(r.planId),'record-divergent');
  ck(r.kind!=='ordinary'||!r.recordedBeforeDay,'ordinary-cannot-be-future');
  dates.add(r.date);ids.add(r.planId);last=r.recordedAt;
 }
 return j;
}
export function appendScenario({mode,journal,expectedRevision,recordedAt,kind,scenario}={}){
 ck(mode==='simulation'&&instant(recordedAt)&&['guided','ordinary'].includes(kind)&&scenario?.mode==='simulation','simulation-required');
 validate(journal);ck(expectedRevision===journal.revision&&journal.records.length<366,'stale-revision');
 let f;
 if(kind==='guided')f=deriveGuidedForecast(scenario).forecast;
 else{
  ck(scenario.ordinary?.input?.now===recordedAt,'ordinary-time-divergent');
  const decision=reviewOrdinaryCalendar(scenario);
  ck(decision.forecastAccepted===true,'ordinary-budget-not-accepted');
  f=previewOrdinaryBudget(scenario).forecast;
 }
 ck(f&&day(f.date)>=day(localDay(recordedAt)),'retroactive-plan');
 const row=Object.freeze({...f,kind,recordedAt,recordedBeforeDay:localDay(recordedAt)<f.date});
 const next={schema:journal.schema,revision:journal.revision+1,records:[...journal.records.map(x=>Object.freeze({...x})),row]};
 validate(next);return Object.freeze({...next,records:Object.freeze(next.records)});
}
export function compareAndProtect({mode,journal,planning,trend,now}={}){
 ck(mode==='simulation'&&instant(now),'simulation-required');validate(journal);
 const date=localDay(now),today=day(date);
 ck(Array.isArray(trend?.rows)&&trend.rows.length===43&&trend.rows.every((r,i)=>day(r.date)===today-42+i),'calendar-mismatch');
 ck(journal.records.every(r=>r.recordedAt<=now),'future-record');
 const recent=journal.records.filter(r=>day(r.date)>=today-42&&day(r.date)<today);
 const eligible=recent.filter(r=>r.recordedBeforeDay);
 const comparisons=recent.map(r=>{
  const q=trend.rows[day(r.date)-today+42];
  let status='unqualified',reason='closed-day-load-unqualified';
  if(!r.recordedBeforeDay){reason='same-day-plan-needs-pre-exercise-proof';}
  else if(q.closed===true&&finite(q.strictLower)&&finite(q.strictUpper)&&q.strictLower<=q.strictUpper){
   status=q.strictLower>r.upper?'above-budget':q.strictUpper>r.upper?'overlap-budget':q.strictUpper<r.upper?'below-budget':'at-budget';
   reason='closed-day-conditional-bounds';
  }
  return {date:r.date,kind:r.kind,status,reason,recordedBeforeDay:r.recordedBeforeDay,dayTotalNotSingleSession:true};
 });
 const priorResult=reviewExecutedLoad({mode,planning,trend,now,budgets:eligible.map(({date,source,basis,planId,upper,recordedBeforeDay})=>({date,source,basis,planId,upper,recordedBeforeDay}))});
 // A recent same-day plan lacks pre-exercise timing proof: protect review,
 // without making a claim of overrun or changing a stronger rest decision.
 const uncertain=new Set(recent.filter(r=>!r.recordedBeforeDay).flatMap(r=>[day(r.date)+1,day(r.date)+2]));
 const rows=priorResult.rows.map(r=>{
  if(!r.editable||r.status!=='available'||r.slot==='already-recorded'||!uncertain.has(day(r.date)))return r;
  return {...r,slot:r.slot==='coach-rest'?'coach-rest':'review-required',decision:r.slot==='coach-rest'?'rest-recommended':'review-required',reasons:[...new Set([...(r.reasons??[]),'same-day-plan-timing-unqualified'])]};
 });
 const plannedSlots=rows.filter(r=>r.slot==='candidate').length;
 const result={...priorResult,rows,plannedSlots,reviewDays:rows.filter(r=>r.slot==='review-required').length,removedCandidates:priorResult.removedCandidates+priorResult.plannedSlots-plannedSlots};
 // Same-day snapshots cannot satisfy R15A's pre-day rule. A separate timing
 // proof must be developed; do not silently mark them as prior-day budgets.
 return {schema:'R15M-comparison-v1',comparisons,planning:result,comparedPriorDay:eligible.length,sameDayUnqualified:recent.length-eligible.length,simulation:true,activePrescription:false,persisted:false,recoveryEstimated:false,actualLoadAttributedToSession:false,catchUpRecommended:false,clockProofEstablished:false};
}
export function publicSummary(r){return {schema:r.schema,comparedPriorDay:r.comparedPriorDay,sameDayUnqualified:r.sameDayUnqualified,counts:Object.fromEntries(['above-budget','overlap-budget','below-budget','at-budget','unqualified'].map(k=>[k,r.comparisons.filter(x=>x.status===k).length])),simulation:true,privateValuesExported:false,activePrescription:false}}

// Shared structural validation; does not establish source or clock authenticity.
export {validate as validateJournal};
