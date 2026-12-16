// R15D — recheck rest after replacing an ordinary opportunity with a special appointment.
// Pilot only: never treat a calendar appointment as an individualized prescription.
import {previewRestAwareCalendar as previewBase} from '../banc-r15b-charge-previsionnelle/bridge.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const DAY=86400000,ck=(v,m)=>{if(!v)throw Error(m)};
const day=s=>{ck(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'invalid-date');const t=Date.parse(s+'T00:00:00Z');ck(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s,'invalid-date');return t/DAY};
export function protectSpecialRecovery(preview,today){
 const s=preview?.summary,l=preview?.ledger;
 ck(s?.schema==='R14M-reservation-preview-v1'&&s.simulation===true&&s.exerciseClearance===false&&s.activePrescription===false&&s.restModel==='R14Z-v1'&&Array.isArray(preview.rows)&&preview.rows.length<=14&&l?.schema==='R14A-appointments-v1'&&Array.isArray(l.months),'invalid-preview');
 const now=day(today),rows=preview.rows;
 ck(rows.every((r,i)=>!i||day(r.date)>day(rows[i-1].date)),'invalid-row-order');
 ck(rows.filter(r=>r.slot==='candidate').length===s.plannedSlots,'slot-count-divergent');
 const special=rows.filter(r=>r.appointment||r.reservation);
 ck(special.length<=1,'multiple-special-slots');
 let replacement=null;
 if(special.length){
  const r=special[0],a=r.appointment??r.reservation,month=today.slice(0,7),entry=l.months.find(x=>x.month===month);
  ck(!(r.appointment&&r.reservation)&&r.slot==='candidate'&&r.editable===true&&r.status==='available'&&day(r.date)>=now&&r.date.slice(0,7)===month&&r.requiresDayReview===true&&a.origin==='coach'&&a.replacesOrdinarySlot===true&&a.requiresDayReview===true&&a.protocol===null,'special-slot-unqualified');
  if(r.appointment)ck(['guided','ftp-review'].includes(a.kind)&&s.appointment===a.kind&&entry?.state==='planned'&&entry.date===r.date&&entry.kind===a.kind,'appointment-divergent');
  else ck(a.kind==='guided-review'&&s.appointment===null&&s.tentativeReservations===1&&entry?.state==='deferred','reservation-divergent');
  replacement={date:r.date,kind:a.kind};
 }else ck(s.appointment===null&&!s.tentativeReservations,'missing-special-slot');
 const cut=replacement?day(replacement.date):Infinity;
 let removed=0,protectedDays=0;
 const next=rows.map(r=>{
  if(r.date===replacement?.date)return {...r,forecastStatus:'special-load-not-yet-qualified',specialRecoveryReview:true};
  const n=day(r.date);
  if(!replacement||n<=cut||n>cut+2||!r.editable||r.status!=='available'||r.slot==='already-recorded')return {...r};
  // Keep the original conservative filter. An FTP review gets a provisional
  // rest reservation; ordinary guided/uncertain reservations require review
  // rather than presuming a hard workout. No actual recovery is inferred.
  const rest=r.slot==='coach-rest'||replacement.kind==='ftp-review';
  if(r.slot==='candidate')removed++;
  protectedDays++;
  return {...r,slot:rest?'coach-rest':'review-required',decision:rest?'rest-recommended':'review-required',reasons:[...new Set([...(r.reasons??[]),replacement.kind==='ftp-review'?'provisional-recovery-after-ftp':'special-session-load-needs-review'])],forecastStatus:'special-recovery-review',restActuallyCompleted:false,activeRecoveryPrescribed:false,specialRecoveryReview:true};
 });
 return {...preview,rows:next,summary:{...s,plannedSlots:s.plannedSlots-removed,restDays:next.filter(r=>r.slot==='coach-rest').length,reviewDays:next.filter(r=>r.slot==='review-required').length,removedCandidates:s.removedCandidates+removed,specialRecovery:{version:'R15D-v1',protectedDays,removedCandidates:removed,replacementLoadUnknown:!!replacement,experimentalProtectionDays:2,requiresReassessment:true,additionalSlots:0},futureRecoveryInferred:false,persisted:false,activePrescription:false,exerciseClearance:false}};
}
export function previewSpecialAwareCalendar(input){
 ck(input?.mode==='simulation','simulation-required');
 return protectSpecialRecovery(previewBase(input),localDay(input.now));
}
