// R15J — reconnect existing duration scenarios with the current rest-aware calendar.
// Recompute the calendar evidence from the same inventory and confirmation ledger.
// Simulation only; no automatic prescription or future readiness inference.
import {review} from '../banc-r10o-local-confirmations/bridge.mjs';
import {durationReference} from '../banc-r11i-durees/duration.mjs';
import {durationScenario} from '../banc-r11l-dose/scenario.mjs';
import {previewCoach} from '../banc-central/sport.mjs';
import {reviewWellbeing} from '../banc-r14k-recuperation-journal/wellbeing.mjs';
import {previewSpecialAwareCalendar} from '../banc-r15d-repos-rendezvous/special.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
export function previewOrdinaryDay({mode,calendar,input,environment,goal,conditions}={}){
 ck(mode==='simulation'&&input?.mode==='simulation'&&['road','indoor'].includes(environment)&&['general','endurance','cadence'].includes(goal),'simulation-required');
 const now=input.now,today=localDay(now);
 ck(calendar?.inv?.asOf===today&&calendar.snapshot?.asOf===today&&calendar.activities===calendar.inv.activities,'calendar-source-divergent');
 const v=review(calendar),ref=durationReference(calendar.snapshot,calendar.inv,v.rec.valid,now);
 // No supplied trend or caller asserted day review is allowed to bypass recomputation.
 const state={date:today,trend:v.t,report:{...v.report,contextVerified:true}};
 const p=previewSpecialAwareCalendar({...input,state}),row=p.rows.find(r=>r.date===today);
 ck(row,'today-missing');
 const wellbeing=reviewWellbeing({mode,journal:input.journal,now});
 const durationEvidence=ref.windows.map(w=>({days:w.days,confirmedDays:w.confirmedDays,...w.byKind[environment]}));
 const base={schema:'R15J-ordinary-preview-v1',date:today,environment,goal,calendarSlot:row.slot,referenceTimeBasis:ref.timeBasis,durationEvidence,historyComplete:ref.windows[2].completeCalendar,scenario:null,simulation:true,activePrescription:false,exerciseClearance:false,recoveryEstimated:false,actualLoadEstimated:false,persisted:false,referenceIsNotTolerance:true};
 const block=reason=>({...base,status:'deferred',reason});
 if(row.slot!=='candidate')return block('calendar-protection');
 if(row.appointment||row.reservation)return block('special-appointment');
 if(p.summary.caution!=='no-reported-alert'||wellbeing.currentObservation!=='recent-today')return block('current-context-review');
 if(conditions?.source!=='simulation-fixture'||conditions.date!==today||conditions.environment!==environment||conditions.environmentQualified!==true||environment==='road'&&(conditions.weather!=='safe'||conditions.routeQualified!==true))return block('conditions-unqualified');
 const decision=previewCoach(v.t,input.journal,now,{goal,environment,weather:environment==='road'?conditions.weather:'unknown',confirmedNow:true,feel:wellbeing.feel});
 const scenario=durationScenario(decision,ref,environment,v.t.rows[42].recordedSessions,now);
 return {...base,status:scenario.status==='scenario-only'?'scenario-only':'deferred',reason:scenario.status==='scenario-only'?'ordinary-duration-scenario':scenario.reason,scenario};
}
export function publicSummary(x){return {schema:x.schema,status:x.status,environment:x.environment,referenceWindows:x.durationEvidence.length,simulation:true,privateDurationValuesExported:false,activePrescription:false}}
