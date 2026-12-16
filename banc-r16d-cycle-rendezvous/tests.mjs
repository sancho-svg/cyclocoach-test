import {emptyLifecycle,appendLifecycle,replayLifecycle,publicSummary} from './lifecycle.mjs';
import {input} from '../banc-r14w-resultat-ftp/fixture.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const add=(r,event)=>appendLifecycle(r,{expectedRevision:r.revision,event:{mode:'simulation',...event}});
function make({road=false,guided=false}={}){
 const a=input(road),start=631065600000+a.messages[0].fields[2]*1000,date=localDay(start),month=date.slice(0,7),now=start+86400000;
 const planning={schema:'R11Q-planning-preview-v1',asOf:date,activePrescription:false,plannedSlots:1,rows:[{date,slot:'candidate',status:'available',editable:true,requiresDayReview:true}]},context={schema:'R10R-training-context-v1',activePrescription:false,caution:'no-reported-alert'};
 const p=add(emptyLifecycle(),{action:'preview',now:start-2000,planning,context,assessmentReady:!guided});
 const s=add(p,{action:'start',now:start-1000,planId:a.plan.id,method:guided?null:a.plan.method,startOffsetS:guided?null:a.plan.startOffsetS,durationS:guided?null:a.plan.durationS});
 const event=guided?{action:'settle-guided',now,outcome:'complete',evidence:{source:'simulation-fixture',planId:a.plan.id,activityId:a.plan.activityId,endedAt:start+1800000,phaseHistoryVerified:true,completed:true,interrupted:false,safetyEvent:false}}:{action:'settle-ftp',now,binding:{source:'simulation-fixture',planId:a.plan.id,activityId:a.plan.activityId,method:a.plan.method,startOffsetS:a.plan.startOffsetS,durationS:a.plan.durationS,date,month},assessment:a};
 return {p,s,event};
}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=(a=make())=>replayLifecycle(add(a.s,a.event));
 test('FTP simulée évaluée et liée au départ',()=>{const r=run();return r.attempts[0].ftpWatts===190&&r.attempts[0].reviewDateUpdated&&r.ledger.lastAssessment.kind==='power-derived'});
 test('référence route sans watts',()=>{const r=run(make({road:true}));return r.attempts[0].ftpWatts===null&&r.ledger.lastAssessment.kind==='reference-no-power'});
 test('interruption conserve échéance',()=>{const a=make();a.event.assessment.outcome.interrupted=true;const r=run(a);return r.attempts[0].state==='interrupted'&&!r.attempts[0].reviewDateUpdated&&r.ledger.lastAssessment===null});
 test('mesures invalides ne réinitialisent pas échéance',()=>{const a=make();a.event.assessment.meta.powerMeasured=false;return run(a).attempts[0].state==='non-evaluable'});
 test('séance guidée ne modifie pas FTP',()=>{const r=run(make({guided:true}));return r.attempts[0].state==='completed'&&r.ledger.lastAssessment===null});
 test('guidée sans phases vérifiées refusée',()=>{const a=make({guided:true});a.event.evidence.phaseHistoryVerified=false;return reject(()=>run(a))});
 test('guidée interrompue sans échéance FTP',()=>{const a=make({guided:true});a.event.outcome='interrupt';return run(a).attempts[0].state==='interrupted'});
 test('résultat sans départ refusé',()=>{const a=make();return reject(()=>add(a.p,a.event))});
 test('fenêtre modifiée après départ refusée',()=>{const a=make();a.event.binding.startOffsetS+=60;a.event.assessment.plan.startOffsetS+=60;return reject(()=>run(a))});
 test('double résultat refusé',()=>{const a=make(),r=add(a.s,a.event);return reject(()=>add(r,a.event))});
 test('révision périmée refusée',()=>{const a=make();return reject(()=>appendLifecycle(a.s,{expectedRevision:0,event:{mode:'simulation',...a.event}}))});
 test('relecture déterministe et sources intactes',()=>{const a=make(),s=JSON.stringify(a),r=add(a.s,a.event);return s===JSON.stringify(a)&&JSON.stringify(replayLifecycle(r))===JSON.stringify(replayLifecycle(JSON.parse(JSON.stringify(r))))});
 test('mode réel refusé',()=>{const a=make();return reject(()=>appendLifecycle(a.s,{expectedRevision:a.s.revision,event:{...a.event,mode:'live'}}))});
 test('résumé sans identifiants ni watts ni prétention de preuve',()=>{const a=make(),r=add(a.s,a.event),p=publicSummary(r),s=JSON.stringify(p);return !s.includes(a.event.binding.planId)&&!s.includes('190')&&!p.sourceAuthenticityProven&&!p.activePrescription});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
