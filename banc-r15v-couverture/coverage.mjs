// R15V — distinguish recorded evidence from complete daily history.
// Prioritize missing confirmation, never automatically close a day or infer rest.
import {review} from '../banc-r10o-local-confirmations/bridge.mjs';
import {recordedReference} from '../banc-r15h-reference-enregistree/reference.mjs';
import {durationReference} from '../banc-r11i-durees/duration.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(v,m)=>{if(!v)throw Error(m)},num=x=>Number.isFinite(x)&&x>=0;
export function assessCoverage({calendar,now}={}){
 const date=localDay(now),v=review(calendar),t=v.t;
 ck(calendar.snapshot.asOf===date&&calendar.inv.asOf===date&&t.rows.length===43&&t.rows[42].date===date,'calendar-divergent');
 const confirmed=new Set(v.rec.valid),stale=new Set(v.rec.stale);
 const rows=t.rows.slice(0,42).map((r,i)=>{
  const raw=calendar.c.rows[i];
  ck(r.date===raw.date&&r.closed===confirmed.has(r.date)&&r.recordedSessions===raw.recordedSessions,'coverage-divergent');
  const bounded=r.closed&&num(r.strictLower)&&num(r.strictUpper)&&r.strictLower<=r.strictUpper;
  return {date:r.date,recordedSessions:r.recordedSessions,confirmed:r.closed,stale:stale.has(r.date),status:r.closed?(r.recordedSessions?'confirmed-with-activity':'confirmed-no-cycling'):stale.has(r.date)?'reconfirm':r.recordedSessions?'recorded-unconfirmed':'unknown',bounded,recordedEvidenceAvailable:r.recordedSessions>0,priority:i>=39?'last-3-days':i>=35?'last-7-days':'background'};
 });
 const window=(n)=>{const a=rows.slice(-n);return {days:n,confirmed:a.filter(r=>r.confirmed).length,missing:a.filter(r=>!r.confirmed).length,unboundedConfirmed:a.filter(r=>r.confirmed&&!r.bounded).length,recordedDays:a.filter(r=>r.recordedEvidenceAvailable).length,completeDailyStrictLoad:a.every(r=>r.bounded)}};
 const windows={recent3:window(3),recent7:window(7),background42:window(42)};
 const recordedLoad=recordedReference({conditional:calendar.c,inventory:calendar.inv,source:calendar.snapshot.source}),duration=durationReference(calendar.snapshot,calendar.inv,v.rec.valid,now);
 const pending=rows.filter(r=>!r.confirmed).sort((a,b)=>b.date.localeCompare(a.date));
 return {schema:'R15V-coverage-v1',asOf:date,rows,windows,confirmationQueue:pending,recordedLoad,duration,completeDailyTrendAvailable:windows.background42.completeDailyStrictLoad,needsRecentReview:!windows.recent3.completeDailyStrictLoad,confirmedDays:confirmed.size,unknownDays:pending.length,todayExcludedFromConfirmation:true,automaticConfirmation:false,missingDaysImputed:false,restInferred:false,recoveryEstimated:false,activePrescription:false,persisted:false,privateValuesExported:false};
}
export function publicSummary(r){return {schema:r.schema,confirmedDays:r.confirmedDays,unknownDays:r.unknownDays,recent3Missing:r.windows.recent3.missing,recent7Missing:r.windows.recent7.missing,unboundedConfirmed:r.windows.background42.unboundedConfirmed,completeDailyTrendAvailable:r.completeDailyTrendAvailable,recordedDurationAvailable:r.duration.windows.some(w=>Object.values(w.byKind).some(k=>k.medianDeclaredMinutes!==null)),automaticConfirmation:false,privateValuesExported:false,activePrescription:false}}
