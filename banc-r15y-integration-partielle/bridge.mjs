// R15Y — attach partial-history illustrations to the central calendar review.
// The illustration never creates, promotes or replaces a calendar slot.
import {review} from '../banc-r10o-local-confirmations/bridge.mjs';
import {reviewPartialHistory} from '../banc-r15w-decision-partielle/decision.mjs';
import {reviewCalendarFromJournal} from '../banc-r15t-journal-calendrier/bridge.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
export function reviewIntegratedDay({mode,calendar,input,budgetJournal,timingEvidence=[],environment,conditions}={}){
 ck(mode==='simulation'&&input?.mode==='simulation','simulation-required');
 const now=input.now,date=localDay(now),v=review(calendar);
 ck(calendar.snapshot.asOf===date&&calendar.inv.asOf===date&&calendar.activities===calendar.inv.activities,'calendar-divergent');
 const state={date,trend:v.t,report:{...v.report,contextVerified:true}};
 const central=reviewCalendarFromJournal({mode,input:{...input,state},budgetJournal,timingEvidence});
 const row=central.calendar.rows.find(r=>r.date===date);
 ck(row,'today-missing');
 const partial=reviewPartialHistory({mode,calendar,journal:input.journal,availability:input.availability,now,environment,conditions});
 const base={schema:'R15Y-integrated-day-v1',central,partialReason:partial.reason,status:'review-required',reason:null,illustration:null,simulation:true,activePrescription:false,exerciseClearance:false,recoveryEstimated:false,slotChanged:false,persisted:false};
 const block=reason=>({...base,reason});
 if(partial.status==='stop')return {...block(partial.reason),status:'stop'};
 if(row.appointment||row.reservation)return block('special-appointment');
 if(row.slot==='coach-rest'||row.specialRecoveryReview||row.reasons?.some(r=>!['load-history-incomplete','context-incomplete'].includes(r)))return block('central-protection');
 if(central.calendar.summary.caution!=='no-reported-alert'&&central.calendar.summary.caution!=='insufficient-context')return block('central-caution');
 if(partial.status==='full-calendar-review')return {...base,status:'full-calendar-review',reason:'established-planner'};
 if(partial.status!=='limited-scenario-only')return block(partial.reason);
 // No illustration beside an outstanding monthly appointment that has not
 // been attempted. Never infer that a missing appointment ledger is complete.
 const l=input.ledger,entry=l?.months?.find(r=>r.month===date.slice(0,7));
 if(!l?.historyVerified||!entry||!['completed','interrupted','non-evaluable'].includes(entry.state))return block('special-history-needs-review');
 if(row.status!=='available'||row.slot!=='review-required')return block('central-slot-not-eligible');
 return {...base,status:'illustration-only',reason:'partial-history-review-not-prescription',illustration:{...partial.scenario,calendarSlotRemains:row.slot,notAnTrainingPlan:true}};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,reason:r.reason,illustrationAvailable:!!r.illustration,slotChanged:false,simulation:true,privateValuesExported:false,activePrescription:false}}
