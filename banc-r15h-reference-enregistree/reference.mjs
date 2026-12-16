// R15H — descriptive references from recorded cycling, not complete daily load.
// Missing days are never zeros. Conditional timer models are not promoted to strict.
import {localTrends} from '../banc-r10n-local-trends/trends.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},num=x=>Number.isFinite(x)&&x>=0;
const median=a=>{const s=[...a].sort((a,b)=>a-b),i=Math.floor(s.length/2);return s.length%2?s[i]:(s[i-1]+s[i])/2};
export function recordedReference({conditional,inventory,source}={}){
 const trend=localTrends(conditional,inventory,source);
 const days=conditional.rows.slice(0,42);
 for(const r of days){
  ck(r.recordedSessions===0||num(r.strictLower)&&num(r.lower)&&r.strictLower<=r.lower+1e-8&&(r.strictUpper===null?r.upper===null:num(r.strictUpper)&&num(r.upper)&&r.strictUpper>=r.strictLower&&r.upper>=r.lower-1e-8&&r.upper<=r.strictUpper+1e-8),'invalid-recorded-bounds');
 }
 function window(a){
  const rr=a.filter(r=>r.recordedSessions>0),n=rr.length;
  const stats=(lo,hi)=>{
   const bounded=rr.filter(r=>r[hi]!==null);
   return {lowerTotal:n?rr.reduce((s,r)=>s+r[lo],0):null,upperTotal:n&&bounded.length===n?rr.reduce((s,r)=>s+r[hi],0):null,
    medianLower:n>=3?median(rr.map(r=>r[lo])):null,medianUpper:n>=3&&bounded.length===n?median(rr.map(r=>r[hi])):null,
    positiveLowerDays:rr.filter(r=>r[lo]>0).length,boundedDays:bounded.length};
  };
  return {calendarDays:a.length,recordedDays:n,recordedSessions:rr.reduce((s,r)=>s+r.recordedSessions,0),daysWithoutRecordedCycling:a.length-n,
   strict:stats('strictLower','strictUpper'),conditional:stats('lower','upper'),completeDailyMean:null};
 }
 const recent=window(days.slice(35)),previous=window(days.slice(0,35)),medium=window(days.slice(14)),long=window(days);
 const compare=(a,b)=>a.medianLower===null||a.medianUpper===null||b.medianLower===null||b.medianUpper===null?'insufficient':a.medianLower>b.medianUpper+1e-8?'higher-recorded-median':a.medianUpper<b.medianLower-1e-8?'lower-recorded-median':'overlap';
 const strict=compare(recent.strict,previous.strict),conditionalDirection=compare(recent.conditional,previous.conditional);
 return {schema:'R15H-recorded-reference-v1',asOf:inventory.asOf,windows:{recent,previous,medium,long},comparison:{strict,conditional:conditionalDirection,modelDependent:strict!==conditionalDirection},signal:strict==='higher-recorded-median'?'review-recorded-load':conditionalDirection==='higher-recorded-median'?'review-conditional-observation':'no-increase-established',calendarConfirmedDays:trend.confirmedDays,unknownDaysImputed:false,restInferred:false,conditionalPromoted:false,fitnessEstimated:false,recoveryEstimated:false,activePrescription:false,readOnly:true};
}
export function publicSummary(x){return {schema:x.schema,recordedDays:x.windows.long.recordedDays,strictPositiveDays:x.windows.long.strict.positiveLowerDays,conditionalPositiveDays:x.windows.long.conditional.positiveLowerDays,activePrescription:false,personalValuesExported:false}}
