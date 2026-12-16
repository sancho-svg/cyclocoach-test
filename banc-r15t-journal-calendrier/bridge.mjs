// R15T — integrate prospective budget journal reconciliation BEFORE special appointments.
// Isolated simulation; future budget records are not automatically reused or activated.
import {adaptRestPlanning} from '../banc-r14z-calendrier-repos/rest.mjs';
import {reviewLoadEvidence} from '../banc-r14c-charge-ponderee/evidence.mjs';
import {reviewWellbeing} from '../banc-r14k-recuperation-journal/wellbeing.mjs';
import {trainingContext} from '../banc-r10r-training-context/context.mjs';
import {combineReferenceEvidence} from '../banc-r14j-preuves-environnements/combine.mjs';
import {previewAppointments} from '../banc-r14a-rendez-vous/appointments.mjs';
import {reserveMonthlySlot} from '../banc-r14m-reservation/reservation.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {anticipateRecovery} from '../banc-r15b-charge-previsionnelle/forecast.mjs';
import {protectSpecialRecovery} from '../banc-r15d-repos-rendezvous/special.mjs';
import {reconcileDailyBudget} from '../banc-r15o-reconciliation/reconcile.mjs';
import {calendarView} from '../banc-r15e-calendrier-explicable/view.mjs';
const order=['stop-and-seek-medical-help','defer-intensity-review','review-before-intensity','insufficient-context','no-reported-alert'];
const ck=(x,m)=>{if(!x)throw Error(m)};
export function reviewCalendarFromJournal({mode,input,budgetJournal,timingEvidence=[]}={}){
 ck(mode==='simulation'&&input?.mode==='simulation','simulation-required');
 const {state,availability,ledger,journal,archive,referenceByKind,now,assessmentReady=false}=input;
 ck(typeof assessmentReady==='boolean'&&(!input.budgets||Array.isArray(input.budgets)&&input.budgets.length===0)&&(!input.forecast||Array.isArray(input.forecast)&&input.forecast.length===0),'unqualified-external-budget');
 const wellbeing=reviewWellbeing({mode,journal,now}),context=trainingContext(state.trend,wellbeing.feel);
 const evidence=combineReferenceEvidence({mode,archive,referenceByKind,trend:state.trend,feel:wellbeing.feel,now});
 const load=reviewLoadEvidence({mode,trend:state.trend,feel:wellbeing.feel,now});
 const caution=[context.caution,wellbeing.caution,evidence.caution,load.caution].sort((a,b)=>order.indexOf(a)-order.indexOf(b))[0];
 const initial=adaptRestPlanning({mode,state,availability,now,caution,loadEvidence:load});
 const compared=reconcileDailyBudget({mode,journal:budgetJournal,planning:initial,trend:state.trend,now,evidence:timingEvidence});
 const planning=anticipateRecovery({mode,planning:compared.planning,trend:state.trend,forecast:[],now});
 const today=localDay(now),preview=previewAppointments(ledger,planning,{...context,caution},{today,expectedRevision:ledger.revision,assessmentReady});
 const result=reserveMonthlySlot({...preview,summary:{...preview.summary,schema:'R14L-evidence-planning-v1',caution,simulation:true}},today);
 const protectedResult=protectSpecialRecovery({...result,summary:{...result.summary,restModel:planning.restModel,executedLoadReview:planning.executedLoadReview,anticipatedLoadReview:planning.anticipatedLoadReview,restDays:planning.restDays,reviewDays:planning.reviewDays,removedCandidates:planning.removedCandidates,historyCompleteForPilot:planning.historyCompleteForPilot,restCompletedInferred:false,persisted:false}},today);
 ck(protectedResult.rows.every(r=>!(r.appointment||r.reservation)||r.slot==='candidate'),'rest-overridden');
 const view=calendarView(protectedResult,today);
 return {schema:'R15T-journal-calendar-v1',calendar:protectedResult,view,comparisons:compared.comparisons,futureRecordsNotActivated:budgetJournal.records.filter(r=>r.date>=today).length,simulation:true,activePrescription:false,exerciseClearance:false,persisted:false,recoveryEstimated:false,clockProofEstablished:false,catchUpRecommended:false};
}
export function publicSummary(r){return {schema:r.schema,comparedDays:r.comparisons.length,opportunities:r.view.counts.opportunities,reviewDays:r.view.counts.review,restDays:r.view.counts.provisionalRest,simulation:true,privateValuesExported:false,activePrescription:false}}
