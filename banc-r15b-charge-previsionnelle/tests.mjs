import {anticipateRecovery} from './forecast.mjs';
import {previewRestAwareCalendar} from './bridge.mjs';
import {input} from '../banc-r14m-reservation/fixtures.mjs';
import {emptyLedger} from '../banc-r14a-rendez-vous/appointments.mjs';
export function runPureTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const make=(today='2026-12-27')=>{
  const now=Date.parse(today+'T12:00:00Z'),d=n=>new Date(now+n*86400000).toISOString().slice(0,10);
  const trend={rows:Array.from({length:43},(_,i)=>({date:d(i-42),closed:i<42,strictLower:i<39&&i%2===0?20:0,strictUpper:i<39&&i%2===0?20:0,recordedSessions:i<39&&i%2===0?1:0}))};
  const planning={asOf:today,restModel:'R14Z-v1',simulation:true,activePrescription:false,plannedSlots:3,removedCandidates:0,rows:Array.from({length:5},(_,i)=>({date:d(i),editable:true,status:'available',slot:i%2===0?'candidate':'available-not-selected',reasons:[]}))};
  const forecast=[0,2,4].map(i=>({date:d(i),planId:'p'+i,source:'simulation-fixture',basis:'heart-reserve-equivalent-minutes-per-day',upper:i===0?40:10,intensity:i===0?'demanding':'easy'}));
  return {mode:'simulation',planning,trend,now,forecast};
 };
 const run=(a=make())=>anticipateRecovery(a),reject=f=>{try{f();return false}catch{return true}};
 test('séance exigeante prévue protège les deux dates suivantes',()=>{const r=run();return r.rows[0].slot==='candidate'&&r.rows[1].slot==='coach-rest'&&r.rows[2].slot==='coach-rest'&&r.rows[4].slot==='candidate'});
 test('frontière dimanche-lundi conserve repos prévu',()=>run().rows[1].date==='2026-12-28'&&run().rows[1].slot==='coach-rest');
 test('frontière décembre-janvier conserve repos prévu',()=>{const r=run(make('2026-12-31'));return r.rows[1].date==='2027-01-01'&&r.rows[1].slot==='coach-rest'});
 test('séance légère ne crée pas protection supplémentaire',()=>{const a=make();a.forecast[0].intensity='easy';a.forecast[0].upper=10;return run(a).plannedSlots===3});
 test('intensité exigeante protège même si budget faible',()=>{const a=make();a.forecast[0].upper=10;return run(a).rows[2].slot==='coach-rest'});
 test('cumul réel et prévu important déclenche réexamen',()=>{const a=make();a.trend.rows[41].strictUpper=35;a.trend.rows[41].strictLower=35;return run(a).rows[0].slot==='review-required'});
 test('jour indisponible ne devient pas repos prescrit',()=>{const a=make();a.planning.rows[1].status='unavailable';a.planning.rows[1].slot='unavailable';return run(a).rows[1].slot==='unavailable'});
 test('séance retirée ne produit pas une charge fictive',()=>{const a=make();a.planning.rows[0].slot='coach-rest';a.planning.plannedSlots=2;return run(a).rows[2].slot==='candidate'});
 test('aucun budget futur inventé',()=>{const a=make();a.forecast=[];const r=run(a);return r.anticipatedLoadReview.missingBudgets===3&&r.plannedSlots===3});
 test('doublon ou unité différente refusés',()=>{const a=make();a.forecast.push({...a.forecast[0]});const b=make();b.forecast[0].basis='watts';return reject(()=>run(a))&&reject(()=>run(b))});
 test('aucun ajout, aucune récupération présumée, données intactes',()=>{const a=make(),s=JSON.stringify(a),r=run(a);return JSON.stringify(a)===s&&r.plannedSlots<=a.planning.plannedSlots&&!r.anticipatedLoadReview.futureRecoveryInferred&&!r.activePrescription});
 return checks;
}
export function runTests(){
 const checks=runPureTests(),test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 test('calendrier complet conserve la priorité du repos sur les rendez-vous',()=>{const a=input(),p=previewRestAwareCalendar(a),first=p.rows.find(x=>x.slot==='candidate');if(!first)return false;a.forecast=[{date:first.date,planId:'future-A',source:'simulation-fixture',basis:'heart-reserve-equivalent-minutes-per-day',upper:20,intensity:'demanding'}];a.ledger=emptyLedger({historyVerified:true});a.assessmentReady=true;const r=previewRestAwareCalendar(a);return r.rows.every(x=>x.slot==='candidate'||!x.appointment&&!x.reservation)&&r.summary.anticipatedLoadReview.additionalSlots===0&&!r.summary.exerciseClearance});
 test('absence de prévision conserve calendrier sans charge inventée',()=>{const r=previewRestAwareCalendar(input());return r.summary.appointment==='guided'&&r.summary.anticipatedLoadReview.reviewedBudgets===0});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
