// R14L — connect qualified observations to the recurring calendar, preview only.
import {combineReferenceEvidence} from '../banc-r14j-preuves-environnements/combine.mjs';
import {reviewWellbeing} from '../banc-r14k-recuperation-journal/wellbeing.mjs';
import {trainingContext} from '../banc-r10r-training-context/context.mjs';
import {fromVerifiedPlanning} from '../banc-r11q-planning/planning.mjs';
import {previewAppointments} from '../banc-r14a-rendez-vous/appointments.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const order=['stop-and-seek-medical-help','defer-intensity-review','review-before-intensity','insufficient-context','no-reported-alert'];
export function previewEvidencePlanning({mode,state,availability,ledger,journal,archive,referenceByKind,now,assessmentReady=false}={}){
 if(mode!=='simulation'||typeof assessmentReady!=='boolean')throw Error('simulation-required');
 const today=localDay(now),planning=fromVerifiedPlanning(state,availability,now);
 const wellbeing=reviewWellbeing({mode,journal,now}),evidence=combineReferenceEvidence({mode,archive,referenceByKind,trend:state.trend,feel:wellbeing.feel,now});
 const context=trainingContext(state.trend,wellbeing.feel),caution=[context.caution,wellbeing.caution,evidence.caution].sort((a,b)=>order.indexOf(a)-order.indexOf(b))[0];
 const preview=previewAppointments(ledger,planning,{...context,caution},{today,expectedRevision:ledger.revision,assessmentReady});
 // Tentative reservation only: no workout or effort activated even if all evidence is favorable.
 if(preview.rows.some((r,i)=>r.slot!==planning.rows[i].slot||r.minutes!==planning.rows[i].minutes||r.candidate!==planning.rows[i].candidate))throw Error('planning-changed');
 return {...preview,summary:{...preview.summary,schema:'R14L-evidence-planning-v1',caution,wellbeingObservation:wellbeing.currentObservation,performanceInterpretation:evidence.interpretation,weeklyCap:planning.weeklyCap,simulation:true,physiologicalReadinessEstimated:false,persisted:false,personalFeelingsExported:false}};
}
