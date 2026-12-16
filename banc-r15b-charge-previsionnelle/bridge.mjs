// STRAT-22: recompute from the current local evidence before allocating recurring slots.
import {adaptRestPlanning} from '../banc-r14z-calendrier-repos/rest.mjs';
import {reviewLoadEvidence} from '../banc-r14c-charge-ponderee/evidence.mjs';
import {reviewWellbeing} from '../banc-r14k-recuperation-journal/wellbeing.mjs';
import {trainingContext} from '../banc-r10r-training-context/context.mjs';
import {combineReferenceEvidence} from '../banc-r14j-preuves-environnements/combine.mjs';
import {previewAppointments} from '../banc-r14a-rendez-vous/appointments.mjs';
import {reserveMonthlySlot} from '../banc-r14m-reservation/reservation.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {reviewExecutedLoad} from '../banc-r15a-charge-executee/executed.mjs';
import {anticipateRecovery} from './forecast.mjs';
const order=['stop-and-seek-medical-help','defer-intensity-review','review-before-intensity','insufficient-context','no-reported-alert'];
export function previewRestAwareCalendar({mode,state,availability,ledger,journal,archive,referenceByKind,now,budgets=[],forecast=[],assessmentReady=false}={}){
 if(mode!=='simulation'||typeof assessmentReady!=='boolean')throw Error('simulation-required');
 const wellbeing=reviewWellbeing({mode,journal,now}),context=trainingContext(state.trend,wellbeing.feel);
 const evidence=combineReferenceEvidence({mode,archive,referenceByKind,trend:state.trend,feel:wellbeing.feel,now});
 const load=reviewLoadEvidence({mode,trend:state.trend,feel:wellbeing.feel,now});
 const caution=[context.caution,wellbeing.caution,evidence.caution,load.caution].sort((a,b)=>order.indexOf(a)-order.indexOf(b))[0];
 const actualPlanning=reviewExecutedLoad({mode,planning:adaptRestPlanning({mode,state,availability,now,caution,loadEvidence:load}),trend:state.trend,budgets,now});
 const planning=anticipateRecovery({mode,planning:actualPlanning,trend:state.trend,forecast,now});
 const today=localDay(now),preview=previewAppointments(ledger,planning,{...context,caution},{today,expectedRevision:ledger.revision,assessmentReady});
 const result=reserveMonthlySlot({...preview,summary:{...preview.summary,schema:'R14L-evidence-planning-v1',caution,simulation:true}},today);
 if(result.rows.some(r=>(r.appointment||r.reservation)&&r.slot!=='candidate'))throw Error('rest-overridden');
 return {...result,summary:{...result.summary,restModel:planning.restModel,executedLoadReview:planning.executedLoadReview,anticipatedLoadReview:planning.anticipatedLoadReview,restDays:planning.restDays,reviewDays:planning.reviewDays,removedCandidates:planning.removedCandidates,historyCompleteForPilot:planning.historyCompleteForPilot,restCompletedInferred:false,persisted:false}};
}
