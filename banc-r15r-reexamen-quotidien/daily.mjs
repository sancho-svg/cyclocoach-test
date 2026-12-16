// R15R — daily reassessment of an experimental alternative, never a commitment to ride.
import {examineConsecutiveDays} from '../banc-r15q-espacement-adaptatif/spacing.mjs';
import {previewSpecialAwareCalendar} from '../banc-r15d-repos-rendezvous/special.mjs';
import {reviewWellbeing} from '../banc-r14k-recuperation-journal/wellbeing.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},finite=x=>Number.isFinite(x)&&x>=0;
const favorable=f=>f?.fatigue==='low'&&f.legs==='fresh'&&f.sleep==='good'&&f.stress==='low'&&f.health==='usual';
export function reassessAlternative({mode,previous,current}={}){
 ck(mode==='simulation'&&previous?.mode==='simulation'&&current?.mode==='simulation'&&Number.isSafeInteger(current.now)&&current.now>previous.input.now,'invalid-review-time');
 ck(!current.forecast||Array.isArray(current.forecast)&&current.forecast.length===0,'external-forecast-not-qualified');
 const earlier=examineConsecutiveDays(previous),today=localDay(current.now);
 const base=previewSpecialAwareCalendar({...current,forecast:[]});
 const currentRow=base.rows.find(r=>r.date===today);
 const result={schema:'R15R-daily-reassessment-v1',status:'deferred',reason:null,base,alternative:null,elapsed:[],currentDay:today,activePrescription:false,exerciseClearance:false,futureRecoveryInferred:false,actualRecoveryEstimated:false,catchUpRecommended:false,simulation:true,persisted:false};
 const block=(reason,elapsed=[])=>({...result,reason,elapsed});
 if(earlier.status!=='alternative-only')return block('no-previous-alternative');
 const bs=[...previous.forecast].sort((a,b)=>a.date.localeCompare(b.date));
 const elapsed=bs.filter(b=>b.date<today).map(b=>{
  const r=current.state.trend.rows.find(r=>r.date===b.date);
  let status='unqualified';
  if(r?.closed===true&&finite(r.strictLower)&&finite(r.strictUpper)&&r.strictLower<=r.strictUpper){
   status=r.recordedSessions===0?'no-cycling-confirmed':r.strictLower>b.upper?'above-budget':r.strictUpper>b.upper?'overlap-budget':'within-ceiling';
  }
  return {date:b.date,status,comparisonToHypotheticalBudget:true,sessionAdherenceEstablished:false};
 });
 const remaining=bs.filter(b=>b.date>=today);
 if(!remaining.length)return block('alternative-expired',elapsed);
 if(elapsed.some(x=>['unqualified','above-budget','overlap-budget'].includes(x.status)))return block('elapsed-load-needs-review',elapsed);
 if(elapsed.some(x=>x.status==='no-cycling-confirmed'))return block('sequence-changed-no-catch-up',elapsed);
 const feel=reviewWellbeing({mode,journal:current.journal,now:current.now});
 if(base.summary.caution!=='no-reported-alert'||feel.currentObservation!=='recent-today'||!favorable(feel.feel))return block('fresh-context-required',elapsed);
 if(remaining[0].date!==today)return block('not-current-day',elapsed);
 if(!currentRow||currentRow.status!=='available'||!['candidate','available-not-selected'].includes(currentRow.slot)||currentRow.appointment||currentRow.reservation)return block('calendar-protection',elapsed);
 if(remaining.length===1){
  if(currentRow.slot!=='candidate')return block('ordinary-review-required',elapsed);
  return {...result,status:'ordinary-review-only',reason:'last-day-requires-ordinary-prescription-review',elapsed};
 }
 const revised=examineConsecutiveDays({mode,input:current,forecast:remaining});
 if(revised.status!=='alternative-only')return block(revised.reason,elapsed);
 return {...result,status:'alternative-only',reason:'recomputed-from-current-evidence',elapsed,alternative:revised.alternative};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,elapsedDays:r.elapsed.length,alternativeAvailable:!!r.alternative,simulation:true,privateValuesExported:false,activePrescription:false}}
