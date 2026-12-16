// R15L — same-day provisional budget feedback into rest-aware calendar.
// Rebuild both previews using the same evidence; never infer future readiness.
import {previewOrdinaryBudget} from '../banc-r15k-budget-ordinaire/budget.mjs';
import {review} from '../banc-r10o-local-confirmations/bridge.mjs';
import {previewSpecialAwareCalendar} from '../banc-r15d-repos-rendezvous/special.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
export function reviewOrdinaryCalendar({mode,ordinary,profile,planId}={}){
 ck(mode==='simulation'&&ordinary?.mode==='simulation'&&ordinary.input?.mode==='simulation','simulation-required');
 ck(ordinary.input.forecast===undefined||Array.isArray(ordinary.input.forecast)&&ordinary.input.forecast.length===0,'external-forecast-not-qualified');
 const now=ordinary.input.now,date=localDay(now),v=review(ordinary.calendar);
 const state={date,trend:v.t,report:{...v.report,contextVerified:true}};
 const input={...ordinary.input,state,forecast:[]},before=previewSpecialAwareCalendar(input);
 const budget=previewOrdinaryBudget({mode,ordinary:{...ordinary,input},profile,planId});
 const base={schema:'R15L-ordinary-calendar-v1',status:'deferred',reason:budget.reason,calendar:before,scenarioMinutes:budget.scenarioMinutes,forecastAccepted:false,removedCandidates:0,simulation:true,activePrescription:false,exerciseClearance:false,futureRecoveryInferred:false,persisted:false};
 if(budget.status!=='scenario-only')return base;
 const after=previewSpecialAwareCalendar({...input,forecast:[budget.forecast]});
 const allowed=new Set(before.rows.filter(r=>r.slot==='candidate').map(r=>r.date));
 ck(after.rows.every(r=>r.slot!=='candidate'||allowed.has(r.date)),'new-candidate-forbidden');
 ck(after.rows.every(r=>!(r.appointment||r.reservation)||r.slot==='candidate'),'special-over-rest');
 const row=after.rows.find(r=>r.date===date);
 const accepted=row?.slot==='candidate'&&!row.appointment&&!row.reservation&&row.forecastStatus==='provisional-budget-reviewed';
 // If the budget is rejected, retain its review decision, never the proposed dose.
 return {...base,status:accepted?'scenario-only':'deferred',reason:accepted?'conditional-budget-reviewed':'budget-review-required',calendar:after,scenarioMinutes:accepted?budget.scenarioMinutes:null,forecastAccepted:accepted,removedCandidates:before.summary.plannedSlots-after.summary.plannedSlots};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,forecastAccepted:r.forecastAccepted,removedCandidates:r.removedCandidates,simulation:true,privateValuesExported:false,activePrescription:false}}
