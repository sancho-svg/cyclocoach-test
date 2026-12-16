// R14E — combined evidence, no automatic exercise decision or health diagnosis.
import {reviewLoadEvidence} from '../banc-r14c-charge-ponderee/evidence.mjs';
import {reviewPerformance} from '../banc-r14d-performance/performance.mjs';
const cautionOrder=['stop-and-seek-medical-help','defer-intensity-review','review-before-intensity','insufficient-context','no-reported-alert'];
export function reviewAthleteEvidence({mode,trend,feel,reference,records,now}={}){
 if(mode!=='simulation')throw Error('simulation-required');
 const load=reviewLoadEvidence({mode,trend,feel,now});
 if((reference==null)!==(records==null))throw Error('partial-performance-input');
 const performance=reference==null?null:reviewPerformance({mode,reference,records,now});
 const direction=performance?.comparison.direction??'insufficient';
 const performanceSignal=direction==='lower-heart-rate'?'favorable-observation':direction==='higher-heart-rate'?'review-adverse-observation':direction==='within-pilot-margin'?'no-large-observed-change':'inconclusive';
 const needs=[];
 if(load.signal==='review-load-increase')needs.push('review-recent-load');
 if(load.signal==='insufficient-load-evidence')needs.push('qualify-load-history');
 if(performanceSignal==='review-adverse-observation')needs.push('review-comparable-performance-and-conditions');
 if(performanceSignal==='inconclusive')needs.push('qualify-comparable-performance');
 const caution=[load.caution,performanceSignal==='review-adverse-observation'?'review-before-intensity':performanceSignal==='inconclusive'?'insufficient-context':'no-reported-alert'].sort((a,b)=>cautionOrder.indexOf(a)-cautionOrder.indexOf(b))[0];
 const interpretation=load.signal==='review-load-increase'&&performanceSignal==='favorable-observation'?'mixed-signals':performanceSignal==='review-adverse-observation'?'investigate-not-diagnose':performanceSignal==='favorable-observation'?'favorable-not-clearance':'no-readiness-conclusion';
 return {schema:'R14E-athlete-evidence-v1',load,performance,performanceSignal,interpretation,caution,needs,assessment:{fitness:'not-estimated',fatigue:'not-estimated',recovery:'not-estimated'},guidedSessionAuthorized:false,ftpAuthorized:false,thresholdChangeAuthorized:false,activePrescription:false,simulation:true,personalFeelingsExported:false};
}
