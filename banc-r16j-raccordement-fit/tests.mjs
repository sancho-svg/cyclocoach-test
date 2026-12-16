import {previewBinarySettlement,publicSummary} from './bridge.mjs';
import {emptyLifecycle,appendLifecycle,replayLifecycle} from '../banc-r16d-cycle-rendezvous/lifecycle.mjs';
import {referenceFixture} from '../banc-r14i-archives-reference/fixture.mjs';
import {roadFixture} from '../banc-r14j-preuves-environnements/road-fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const t=1165399200,ms=631065600000+t*1000,date=localDay(ms);
const add=(r,e)=>appendLifecycle(r,{expectedRevision:r.revision,event:{mode:'simulation',...e}});
async function make(opts={}){
 const raw=referenceFixture({start:t,elapsed:3900,sub:6,grade:0,power:200,...opts}),expectedHash=await hash(raw),planId='p-native';
 const planning={schema:'R11Q-planning-preview-v1',asOf:date,activePrescription:false,plannedSlots:1,rows:[{date,slot:'candidate',status:'available',editable:true,requiresDayReview:true}]},context={schema:'R10R-training-context-v1',activePrescription:false,caution:'no-reported-alert'};
 const p=add(emptyLifecycle(),{action:'preview',now:ms-2000,planning,context,assessmentReady:true});
 const register=add(p,{action:'start',now:ms-1000,planId,method:'power-20',startOffsetS:2700,durationS:1200});
 return {mode:'simulation',register,expectedRevision:register.revision,raw,expectedHash,planId,now:ms+86400000,meta:{source:'simulation-fixture',activityId:expectedHash,primary:true,archiveIntegrityVerified:true,protocolAssociationVerified:true,heartSensorVerified:true,powerMeasured:true,calibrationVerified:true,powerDevice:'fixture-meter',warmupProtocolVerified:true,conditionsVerified:true},outcome:{planId,activityId:expectedHash,completed:true,interrupted:false,safetyEvent:false,phaseHistoryVerified:true}};
}
async function makeRoad(){
 const raw=roadFixture({start:t,elapsed:1800,sub:7,grade:0}),expectedHash=await hash(raw),planId='p-road';
 const planning={schema:'R11Q-planning-preview-v1',asOf:date,activePrescription:false,plannedSlots:1,rows:[{date,slot:'candidate',status:'available',editable:true,requiresDayReview:true}]},context={schema:'R10R-training-context-v1',activePrescription:false,caution:'no-reported-alert'};
 const p=add(emptyLifecycle(),{action:'preview',now:ms-2000,planning,context,assessmentReady:true});
 const register=add(p,{action:'start',now:ms-1000,planId,method:'road-reference',startOffsetS:600,durationS:1200});
 return {mode:'simulation',register,expectedRevision:register.revision,raw,expectedHash,planId,now:ms+86400000,meta:{source:'simulation-fixture',activityId:expectedHash,primary:true,archiveIntegrityVerified:true,protocolAssociationVerified:true,heartSensorVerified:true,powerMeasured:false,conditionsVerified:true,noDraftingConfirmed:true,protocol:'reference-A',setup:'bike-A',surface:'dry',weather:{sourceQualified:true,activityId:expectedHash,fromMs:ms+600000,toMs:ms+1800000,complete:true,temperature:19,headwind:0,crosswind:1}},outcome:{planId,activityId:expectedHash,completed:true,interrupted:false,safetyEvent:false,phaseHistoryVerified:true}};
}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 await test('FIT binaire artificiel lié au départ et résultat rejouable',async()=>{const r=await previewBinarySettlement(await make());return r.status==='fixture-settled'&&replayLifecycle(r.next).attempts[0].ftpWatts===190&&!r.realHistoryUpdated});
 await test('chronométrage non strict ne clôture pas rendez-vous',async()=>{const r=await previewBinarySettlement(await make({events:false}));return r.status==='review-required'&&r.next===null&&r.reason==='strict-clock-required'});
 await test('provenance capteur manquante : non évaluable',async()=>{const a=await make();a.meta.calibrationVerified=false;const r=await previewBinarySettlement(a);return r.attemptState==='non-evaluable'&&replayLifecycle(r.next).ledger.lastAssessment===null});
 await test('interruption ne reporte pas échéance',async()=>{const a=await make();a.outcome.interrupted=true;const r=await previewBinarySettlement(a);return r.attemptState==='interrupted'&&replayLifecycle(r.next).ledger.lastAssessment===null});
 await test('autre rendez-vous refusé',async()=>{const a=await make();return reject(()=>previewBinarySettlement({...a,planId:'other'}))});
 await test('preuve associée à un autre FIT refusée',async()=>{const a=await make();a.meta.activityId='wrong';return reject(()=>previewBinarySettlement(a))});
 await test('révision périmée refusée',async()=>{const a=await make();return reject(()=>previewBinarySettlement({...a,expectedRevision:0}))});
 await test('aucun résultat double',async()=>{const a=await make(),r=await previewBinarySettlement(a);return reject(()=>previewBinarySettlement({...a,register:r.next,expectedRevision:r.next.revision}))});
 await test('mode réel interdit',async()=>{const a=await make();return reject(()=>previewBinarySettlement({...a,mode:'live'}))});
 await test('sources intactes et résumé sans empreinte ni puissance',async()=>{const a=await make(),s=JSON.stringify(a.register),r=await previewBinarySettlement(a),p=JSON.stringify(publicSummary(r));return JSON.stringify(a.register)===s&&!p.includes(a.expectedHash)&&!p.includes('190')&&!r.sourceAuthenticityProven});
 await test('référence route native sans puissance : aucun watt inventé',async()=>{const r=await previewBinarySettlement(await makeRoad()),s=replayLifecycle(r.next);return r.attemptState==='completed'&&s.ledger.lastAssessment.kind==='reference-no-power'&&s.attempts[0].ftpWatts===null});
 await test('météo absente : référence route non évaluée et échéance inchangée',async()=>{const a=await makeRoad();delete a.meta.weather;const r=await previewBinarySettlement(a);return r.attemptState==='non-evaluable'&&replayLifecycle(r.next).ledger.lastAssessment===null});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
