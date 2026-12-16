import {settleAssessment,publicSummary} from './settlement.mjs';
import {input} from './fixture.mjs';
import {emptyLedger,previewAppointments,recordOutcome} from '../banc-r14a-rendez-vous/appointments.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 function make(road=false){
  const a=input(road),start=631065600000+a.messages[0].fields[2]*1000,now=start+86400000,date=localDay(start),month=date.slice(0,7);
  const old=emptyLedger({historyVerified:true}),planning={schema:'R11Q-planning-preview-v1',asOf:date,activePrescription:false,plannedSlots:1,rows:[{date,slot:'candidate',status:'available',editable:true,requiresDayReview:true}]},context={schema:'R10R-training-context-v1',activePrescription:false,caution:'no-reported-alert'};
  const l=previewAppointments(old,planning,context,{today:date,expectedRevision:0,assessmentReady:true}).ledger,ledger=recordOutcome(l,{expectedRevision:l.revision,month,date,action:'start'});
  return {mode:'simulation',ledger,history:[],expectedRevision:ledger.revision,now,binding:{source:'simulation-fixture',ledgerRevision:ledger.revision,planId:a.plan.id,activityId:a.plan.activityId,method:a.plan.method,startOffsetS:a.plan.startOffsetS,durationS:a.plan.durationS,date,month},assessment:a};
 }
 const run=(edit=()=>{},road=false)=>{const a=make(road);edit(a);return settleAssessment(a)},reject=f=>{try{f();return false}catch{return true}};
 test('FTP valide actualise échéance et conserve nature estimée',()=>{const r=run();return r.summary.status==='completed'&&r.summary.reviewDateUpdated&&r.ledger.lastAssessment.kind==='power-derived'&&r.assessment.ftpEstimated});
 test('référence sans puissance actualise échéance de réévaluation seulement',()=>{const r=run(()=>{},true);return r.ledger.lastAssessment.kind==='reference-no-power'&&r.assessment.ftpWatts===null});
 test('FTP invalide ne réinitialise pas échéance',()=>{const r=run(x=>x.assessment.meta.powerMeasured=false);return r.summary.status==='non-evaluable'&&!r.summary.reviewDateUpdated&&r.ledger.lastAssessment===null});
 test('interruption préserve échéance',()=>{const r=run(x=>x.assessment.outcome.interrupted=true);return r.summary.status==='interrupted'&&!r.summary.reviewDateUpdated});
 test('révision périmée refusée',()=>reject(()=>run(x=>x.expectedRevision--)));
 test('séance non démarrée refusée',()=>reject(()=>run(x=>x.ledger.months[0].state='planned')));
 test('date du FIT liée au rendez-vous',()=>reject(()=>run(x=>x.binding.date='2026-01-01')));
 test('fenêtre de test modifiée refusée',()=>reject(()=>run(x=>x.assessment.plan.startOffsetS+=60)));
 test('changement de méthode après départ refusé',()=>reject(()=>run(x=>x.assessment.plan.method='road-reference')));
 test('activité étrangère refusée',()=>reject(()=>run(x=>x.assessment.plan.activityId='other')));
 test('résultat ne peut précéder fin du FIT',()=>reject(()=>run(x=>x.now=0)));
 test('double achèvement refusé',()=>{const a=make(),r=settleAssessment(a);return reject(()=>settleAssessment({...a,ledger:r.ledger,expectedRevision:r.ledger.revision,binding:{...a.binding,ledgerRevision:r.ledger.revision},history:r.history}))});
 test('historique divergent refusé',()=>reject(()=>run(x=>x.history=[{month:'2000-01',planId:'p',activityId:'a',state:'completed',result:'power-derived'}])));
 test('aucune écriture ou export de référence personnelle',()=>{const a=make(),s=JSON.stringify(a),r=settleAssessment(a);return s===JSON.stringify(a)&&!r.summary.persisted&&!JSON.stringify(publicSummary(r)).includes(a.binding.activityId)});
 test('mode réel refusé',()=>reject(()=>run(x=>x.mode='live')));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
