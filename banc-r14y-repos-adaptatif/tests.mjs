import {adaptRestPlanning} from './rest.mjs';
import {fixture,now} from '../banc-r14e-synthese-forme/load-fixture.mjs';
import {emptyAvailability,setAvailability,horizon} from '../banc-r11n-disponibilites/availability.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {planSlots} from '../banc-r11q-planning/planning.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const date=localDay(now),make=(load=i=>i%2===0?20:0,missing=[],todayRecorded=0)=>{
  const trend=fixture(load,missing,0,0,todayRecorded),availability=setAvailability(emptyAvailability(),{asOf:date,expectedRevision:0,explicit:true,selected:horizon(now).days.filter(d=>d.editable).map(d=>d.date)},now);
  return {mode:'simulation',state:{date,trend,report:{verified:true,contextVerified:true,historyReadOnly:true}},availability,now,caution:'no-reported-alert',loadEvidence:{schema:'R14C-load-evidence-v1',simulation:true,activePrescription:false,coverage:{closedDays:trend.confirmedDays},backgroundLoad:{strict:{complete:true,lower:20,upper:20}}}};
 };
 const run=(a=make())=>adaptRestPlanning(a),row=(r,d)=>r.rows.find(x=>x.date===d),reject=f=>{try{f();return false}catch{return true}};
 test('charge exigeante hier : deux jours de repos proposés, pas réalisés',()=>{const r=run(make(i=>i===41?80:i%2===0?20:0));return row(r,'2026-12-16').slot==='coach-rest'&&row(r,'2026-12-17').slot==='coach-rest'&&!row(r,'2026-12-16').restActuallyCompleted});
 test('effort léger ne crée pas de repos supplémentaire',()=>run().restDays===0);
 test('charge cumulée sur plusieurs séances',()=>{const r=run(make(i=>i>=39&&i<=41?25:i%2===0?20:0));return row(r,date).reasons.includes('accumulated-recent-load')});
 test('jour indisponible ne devient pas repos prescrit',()=>{const a=make(i=>i===41?80:20);a.availability=setAvailability(a.availability,{asOf:date,expectedRevision:a.availability.revision,explicit:true,selected:['2026-12-18']},now);return row(run(a),date).decision==='unavailable'});
 test('données manquantes : réexamen, pas repos inventé',()=>{const r=run(make(i=>20,[41]));return row(r,date).slot==='review-required'&&!r.confirmedRestInferred});
 test('ressenti insuffisant ne valide pas récupération',()=>{const a=make();a.caution='insufficient-context';return row(run(a),date).slot==='review-required'});
 test('signal défavorable du jour prioritaire',()=>{const a=make();a.caution='defer-intensity-review';return row(run(a),date).slot==='review-required'});
 test('activité imprévue aujourd’hui protège lendemain',()=>{const r=run(make(i=>i%2===0?20:0,[],1));return row(r,'2026-12-17').slot==='review-required'&&row(r,date).slot==='already-recorded'});
 test('jamais de créneau supplémentaire ni assouplissement',()=>{const a=make(),r=run(a),p=planSlots(a.availability,a.state.trend,now);return r.rows.every((x,i)=>x.slot!=='candidate'||p.rows[i].slot==='candidate')&&r.plannedSlots<=p.plannedSlots&&r.additionalSlots===0});
 test('aucune récupération active assimilée au repos',()=>run().rows.every(x=>!x.activeRecoveryPrescribed&&!x.restActuallyCompleted));
 test('absence de référence de charge : prudence',()=>{const a=make();a.loadEvidence.backgroundLoad.strict.complete=false;return row(run(a),date).slot==='review-required'});
 test('contexte non vérifié ou mode réel refusés',()=>{const a=make();a.state.report.verified=false;return reject(()=>run(a))&&reject(()=>run({...make(),mode:'live'}))});
 test('sources intactes et réexamen déterministe',()=>{const a=make(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&JSON.stringify(r)===JSON.stringify(run(a))&&!r.activePrescription});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
