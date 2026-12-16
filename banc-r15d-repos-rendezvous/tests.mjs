import {protectSpecialRecovery,previewSpecialAwareCalendar} from './special.mjs';
import {input,journal,envelope} from '../banc-r14m-reservation/fixtures.mjs';
import {emptyLedger} from '../banc-r14a-rendez-vous/appointments.mjs';
export function runPureTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const make=(kind='ftp-review',today='2026-12-30')=>{
  const dates=Array.from({length:5},(_,i)=>new Date(Date.parse(today+'T12:00:00Z')+i*86400000).toISOString().slice(0,10)),reservation=kind==='guided-review';
  const a={kind,origin:'coach',replacesOrdinarySlot:true,requiresDayReview:true,protocol:null};
  return {summary:{schema:'R14M-reservation-preview-v1',restModel:'R14Z-v1',simulation:true,activePrescription:false,exerciseClearance:false,appointment:reservation?null:kind,tentativeReservations:reservation?1:0,plannedSlots:3,removedCandidates:0},ledger:{schema:'R14A-appointments-v1',months:[{month:today.slice(0,7),kind:reservation?'guided':kind,state:reservation?'deferred':'planned',date:reservation?null:today}]},rows:dates.map((date,i)=>({date,editable:true,status:'available',slot:i%2===0?'candidate':'available-not-selected',requiresDayReview:true,appointment:i===0&&!reservation?a:null,reservation:i===0&&reservation?a:null,forecastStatus:'provisional-budget-reviewed',reasons:[]}))};
 };
 const run=(p=make(),today='2026-12-30')=>protectSpecialRecovery(p,today),reject=f=>{try{f();return false}catch{return true}};
 test('FTP remplace charge ordinaire, protège deux dates',()=>{const r=run();return r.rows[0].forecastStatus==='special-load-not-yet-qualified'&&r.rows[1].slot==='coach-rest'&&r.rows[2].slot==='coach-rest'&&r.summary.plannedSlots===2});
 test('protection traverse changement de mois',()=>run().rows[2].date==='2027-01-01'&&run().rows[2].slot==='coach-rest');
 test('séance guidée inconnue entraîne réexamen plutôt que repos imposé',()=>{const r=run(make('guided'));return r.rows[1].slot==='review-required'&&r.rows[2].slot==='review-required'});
 test('réservation provisoire ne devient pas effort exigeant',()=>{const r=run(make('guided-review'));return r.rows[2].slot==='review-required'&&!r.summary.appointment});
 test('repos déjà décidé demeure prioritaire',()=>{const p=make('guided');p.rows[1].slot='coach-rest';return run(p).rows[1].slot==='coach-rest'});
 test('indisponibilité conservée',()=>{const p=make();p.rows[1].status='unavailable';p.rows[1].slot='unavailable';return run(p).rows[1].slot==='unavailable'});
 test('aucun remplacement hors fenêtre de protection',()=>run().rows[4].slot==='candidate');
 test('annulation de rendez-vous ne conserve pas protection fictive',()=>{const p=make();p.rows[0].appointment=null;p.summary.appointment=null;p.ledger.months[0].state='deferred';return run(p).summary.specialRecovery.protectedDays===0&&run(p).summary.plannedSlots===3});
 test('rendez-vous sur repos rejeté',()=>{const p=make();p.rows[0].slot='coach-rest';p.summary.plannedSlots--;return reject(()=>run(p))});
 test('deux rendez-vous ou registre divergent rejetés',()=>{const p=make(),q=make();p.rows[2].appointment=p.rows[0].appointment;q.ledger.months[0].date='2026-12-31';return reject(()=>run(p))&&reject(()=>run(q))});
 test('aucune écriture ou récupération présumée',()=>{const p=make(),s=JSON.stringify(p),r=run(p);return s===JSON.stringify(p)&&!r.summary.persisted&&!r.summary.futureRecoveryInferred&&!r.summary.activePrescription&&!r.summary.exerciseClearance});
 return checks;
}
export function runTests(){
 const checks=runPureTests(),test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 test('chaîne complète FTP protège créneaux suivants',()=>{const a=input();a.ledger=emptyLedger({historyVerified:true});a.assessmentReady=true;const r=previewSpecialAwareCalendar(a),row=r.rows.find(x=>x.appointment);return row?.appointment.kind==='ftp-review'&&r.summary.specialRecovery.protectedDays>0&&r.rows.every(x=>x.slot==='candidate'||!x.appointment&&!x.reservation)});
 test('chaîne complète guidée ne présume pas intensité',()=>{const r=previewSpecialAwareCalendar(input());return r.summary.appointment==='guided'&&r.summary.specialRecovery.replacementLoadUnknown&&r.summary.specialRecovery.protectedDays>0});
 test('signal défavorable reporte rendez-vous sans protection fictive',()=>{const a=input();a.journal=journal([[0,{fatigue:'high'}]]);const r=previewSpecialAwareCalendar(a);return r.summary.appointment===null&&r.summary.specialRecovery.protectedDays===0});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
