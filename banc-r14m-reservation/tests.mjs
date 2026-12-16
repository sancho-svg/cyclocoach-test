import {reserveMonthlySlot,previewMonthlyReservation} from './reservation.mjs';
import {input,journal,envelope} from './fixtures.mjs';
import {series,road} from '../banc-r14e-synthese-forme/performance-fixture.mjs';
import {emptyLedger,recordOutcome} from '../banc-r14a-rendez-vous/appointments.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
export function runPureTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const base=()=>({summary:{schema:'R14L-evidence-planning-v1',simulation:true,activePrescription:false,exerciseClearance:false,caution:'insufficient-context',reason:'readiness-review',ftpDue:false},ledger:{schema:'R14A-appointments-v1',months:[{month:'2026-12',state:'deferred',reason:'readiness-review'}]},rows:[{date:'2026-12-17',slot:'candidate',status:'available',editable:true,requiresDayReview:true,appointment:null}]});
 const run=p=>reserveMonthlySlot(p,'2026-12-16');
 test('incertitude seule permet réservation',()=>run(base()).rows[0].reservation?.origin==='coach');
 test('aucune prescription ni effort imposé',()=>{const r=run(base());return r.rows[0].reservation.protocol===null&&!r.summary.activePrescription&&!r.summary.exerciseClearance});
 test('signaux défavorables interdisent réservation',()=>['defer-intensity-review','review-before-intensity','stop-and-seek-medical-help'].every(caution=>{const p=base();p.summary.caution=caution;return !run(p).summary.tentativeReservations}));
 test('séance déjà commencée non remplacée',()=>{const p=base();p.ledger.months[0].state='started';return !run(p).summary.tentativeReservations});
 test('pas de créneau ajouté hors mois',()=>{const p=base();p.rows[0].date='2027-01-03';return !run(p).summary.tentativeReservations});
 test('FTP en attente non transformée en protocole',()=>{const p=base();p.summary.ftpDue=true;return run(p).rows[0].reservation.ftpReviewPending});
 test('réservation répétable sans écriture',()=>{const p=base(),b=JSON.stringify(p),r=run(p);return b===JSON.stringify(p)&&JSON.stringify(r)===JSON.stringify(run(p))&&!r.summary.reservationPersisted&&r.summary.additionalSlots===0});
 return checks;
}
export function runTests(){
 const checks=runPureTests(),test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const run=(o={})=>previewMonthlyReservation({...input(),...o});
 test('historique sans référence conserve créneau à examiner',()=>{const r=run({archive:envelope([])});return r.summary.tentativeReservations===1&&r.summary.appointment===null});
 test('absence de ressenti ne crée pas une fausse autorisation',()=>{const r=run({journal:journal([])});return r.summary.tentativeReservations===1&&!r.summary.exerciseClearance});
 test('fatigue déclarée reporte y compris réservation',()=>run({journal:journal([[0,{fatigue:'high'}]])}).summary.tentativeReservations===0);
 test('données favorables conservent rendez-vous sans doublon',()=>{const r=run();return r.summary.appointment==='guided'&&r.summary.tentativeReservations===0});
 test('régression observée bloque réservation',()=>run({archive:envelope(series(road,145,135))}).summary.tentativeReservations===0);
 test('FTP due mais non qualifiée reste à examiner',()=>{const r=run({ledger:emptyLedger({historyVerified:true}),archive:envelope([]),assessmentReady:false});return r.rows.some(x=>x.reservation?.ftpReviewPending)&&r.summary.appointment===null});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
