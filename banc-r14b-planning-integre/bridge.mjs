// R14B — simulation of the actual planning/context adapters; no live data writes.
import {fromVerifiedPlanning} from '../banc-r11q-planning/planning.mjs';
import {trainingContext} from '../banc-r10r-training-context/context.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {previewAppointments} from '../banc-r14a-rendez-vous/appointments.mjs';
export function reviewRecurringPlanning({mode,state,availability,ledger,feel,now,assessmentReady=false}={}){
 if(mode!=='simulation'||typeof assessmentReady!=='boolean')throw Error('simulation-required');
 const today=localDay(now),planning=fromVerifiedPlanning(state,availability,now),context=trainingContext(state.trend,feel);
 const review=previewAppointments(ledger,planning,context,{today,expectedRevision:ledger.revision,assessmentReady});
 if(review.rows.filter(r=>r.appointment).length>1||review.rows.some((r,i)=>r.slot!==planning.rows[i].slot||r.minutes!==planning.rows[i].minutes||r.candidate!==planning.rows[i].candidate))throw Error('changed-original-planning');
 return {...review,summary:{...review.summary,simulation:true,weeklyCap:planning.weeklyCap,contextCaution:context.caution,fitnessEstimated:false,recoveryEstimated:false,persisted:false,personalFeelingsExported:false}};
}
