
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
import {createPhaseRecorder} from '../banc-r16l-enregistrement-phases/recorder.mjs';
import {openFixture,dropFixture,appendFixture} from '../banc-r16e-resultats-transaction/store.mjs';
import {inspectRecordedFixture,settleRecordedFixture,reviewRecordedRegister,publicSummary} from './pipeline.mjs';
function record(a){
 const p=replayLifecycle(a.register).started,r=createPhaseRecorder({mode:'simulation',started:p}),boundary=p.startOffsetS*1000,total=boundary+1200000;
 r.start({mono:1000,wall:ms});
 for(let e=1000;e<=total;e+=1000)r.observe({mono:1000+e,wall:ms+e,phase:e<boundary?'warmup':e<total?'assessment':'assessment-end',qualified:true});
 return {...a,recorderResult:r.result()};
}
export async function runBrowserTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const name='cyclocoach-r16e-fixture-r16m-pipeline',roadName=name+'-road';let db,road;
 await dropFixture(name);await dropFixture(roadName);
 const seed=async(db,a)=>{for(let i=0;i<a.register.events.length;i++){const r=await appendFixture(db,{expectedRevision:i,event:a.register.events[i]});if(!r.postWriteVerified)throw Error('seed-failed')}};
 try{
  const a=record(await make());db=await openFixture(name);await seed(db,a);
  await test('journal incomplet ne clôture pas rendez-vous',async()=>await reject(()=>settleRecordedFixture(db,{...a,recorderResult:{state:'recording'}}))&&(await inspectRecordedFixture(db)).register.revision===2);
  await test('FIT non qualifié ne modifie pas registre',async()=>{const b=record(await make({events:false})),r=await settleRecordedFixture(db,b);return !r.committed&&(await inspectRecordedFixture(db)).register.revision===2});
  await test('trace contradictoire ne modifie pas registre',async()=>{const b=structuredClone(a);b.recorderResult.trace.frames[100].phase='assessment';const r=await settleRecordedFixture(db,b);return !r.committed&&(await inspectRecordedFixture(db)).register.revision===2});
  await test('enregistrement complet et trace conservée',async()=>{const r=await settleRecordedFixture(db,a),v=await inspectRecordedFixture(db);return r.postWriteVerified&&v.register.events.at(-1).phaseTrace.frames.length===3901&&v.review.attempts[0].ftpWatts===190});
  await test('second résultat refusé',()=>reject(()=>settleRecordedFixture(db,a)));
  await test('fermeture et relecture requalifient la trace',async()=>{db.close();db=await openFixture(name);const v=await inspectRecordedFixture(db);return v.review.traceReviewCompleted&&!v.review.realClockProof&&!v.review.binaryRehashedOnRead});
  await test('trace absente ou altérée au rejeu refusée',async()=>{const v=await inspectRecordedFixture(db),r=structuredClone(v.register);delete r.events.at(-1).phaseTrace;return reject(()=>reviewRecordedRegister(r))});
  await test('référence route native enregistrée sans watts',async()=>{const a=record(await makeRoad());road=await openFixture(roadName);await seed(road,a);const r=await settleRecordedFixture(road,a),v=await inspectRecordedFixture(road);return r.postWriteVerified&&v.review.attempts[0].ftpWatts===null&&v.review.ledger.lastAssessment.kind==='reference-no-power'&&!publicSummary(r).privateValuesExported});
 }finally{db?.close();road?.close();await dropFixture(name);await dropFixture(roadName)}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
