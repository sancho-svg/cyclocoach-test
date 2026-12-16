// R14M — a calendar reservation is not a prescription or a readiness decision.
import {previewEvidencePlanning} from '../banc-r14l-planning-preuves/bridge.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
export function reserveMonthlySlot(preview,today){
 const s=preview?.summary;
 check(s?.schema==='R14L-evidence-planning-v1'&&s.simulation===true&&s.activePrescription===false&&s.exerciseClearance===false&&Array.isArray(preview.rows)&&preview.ledger?.schema==='R14A-appointments-v1','invalid-preview');
 check(typeof today==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(today)&&Number.isFinite(Date.parse(today+'T00:00:00Z'))&&new Date(Date.parse(today+'T00:00:00Z')).toISOString().slice(0,10)===today,'invalid-date');
 const month=today.slice(0,7),entry=preview.ledger.months.find(r=>r.month===month);
 let candidate=null;
 // Uncertainty alone permits a placeholder; current adverse evidence does not.
 if(s.caution==='insufficient-context'&&s.reason==='readiness-review'&&entry?.state==='deferred'&&entry.reason==='readiness-review'&&!preview.rows.some(r=>r.appointment)){
  candidate=preview.rows.filter(r=>r.slot==='candidate'&&r.editable===true&&r.status==='available'&&r.requiresDayReview===true&&r.date>=today&&r.date.slice(0,7)===month).sort((a,b)=>a.date.localeCompare(b.date))[0]?.date??null;
 }
 const rows=preview.rows.map(r=>({...r,reservation:r.date===candidate?{kind:'guided-review',origin:'coach',replacesOrdinarySlot:true,requiresDayReview:true,protocol:null,ftpReviewPending:s.ftpDue===true,activePrescription:false}:null}));
 return {...preview,rows,summary:{...s,schema:'R14M-reservation-preview-v1',tentativeReservations:candidate?1:0,additionalSlots:0,reservationPersisted:false,reservationIsNotAppointment:true,activePrescription:false,exerciseClearance:false}};
}
export function previewMonthlyReservation(input){
 if(input?.mode!=='simulation')throw Error('simulation-required');
 return reserveMonthlySlot(previewEvidencePlanning(input),localDay(input.now));
}
