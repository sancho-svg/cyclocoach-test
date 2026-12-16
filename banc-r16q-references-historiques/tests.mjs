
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


function record(a){
 const p=replayLifecycle(a.register).started,r=createPhaseRecorder({mode:'simulation',started:p}),boundary=p.startOffsetS*1000,total=boundary+1200000;
 r.start({mono:1000,wall:ms});
 for(let e=1000;e<=total;e+=1000)r.observe({mono:1000+e,wall:ms+e,phase:e<boundary?'warmup':e<total?'assessment':'assessment-end',qualified:true});
 return {...a,recorderResult:r.result()};
}
import {previewTraceBoundSettlement} from '../banc-r16k-trace-phases/trace.mjs';

async function settled(a){
 const r=await previewTraceBoundSettlement({...a,trace:a.recorderResult.trace});
 const event={...r.next.events.at(-1),tracePolicy:'R16M-prospective-fixture-v1',phaseTrace:a.recorderResult.trace};
 return {...a.register,revision:a.register.revision+1,events:[...a.register.events,event]};
}
import {emptyRegister,declareHistory} from '../banc-r16a-registre-rendezvous/register.mjs';
import {reviewHistoricalReferences,publicSummary} from './review.mjs';
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const a=record(await make()),register=await settled(a),args={mode:'simulation',register,declarations:emptyRegister(),now:ms+86400000,resolveOriginal:async id=>id===a.expectedHash?a.raw:null};
 await test('résultat historique cohérent mais aucune FTP actuelle',async()=>{const r=await reviewHistoricalReferences(args);return r.historicalFixtureReference.ftpEstimateWatts===190&&r.currentFTP===null&&!r.realAssessmentVerified});
 await test('original absent : référence et échéance utilisable suspendues, historique conservé',async()=>{const r=await reviewHistoricalReferences({...args,resolveOriginal:async()=>null});return r.latestCompleted.state==='completed'&&r.historicalFixtureReference===null&&r.historicalFixtureReviewDate===null&&r.recordedReviewDate!==null&&r.reviewDateRequiresRequalification});
 await test('original divergent : pas de watts historiques exposés',async()=>{const b=await make({power:201}),r=await reviewHistoricalReferences({...args,resolveOriginal:async()=>b.raw});return r.latestCompleted.ftpEstimateWatts===null&&r.latestCompleted.originalStatus==='original-hash-divergent'});
 await test('référence route distincte et aucun watt',async()=>{const b=record(await makeRoad()),r=await reviewHistoricalReferences({...args,register:await settled(b),resolveOriginal:async()=>b.raw});return r.historicalFixtureReference.roadReference!==null&&r.historicalFixtureReference.ftpEstimateWatts===null&&r.currentFTP===null});
 await test('déclaration facultative ne remplace jamais le résultat archivé',async()=>{const declarations=declareHistory(emptyRegister(),{explicit:true,expectedRevision:0,status:'declared-assessment',date,method:'reference-no-power'},args.now),r=await reviewHistoricalReferences({...args,declarations});return r.declaredReference.kind==='reference-no-power'&&r.historicalFixtureReference.ftpEstimateWatts===190&&!r.declarationOverridesAssessment});
 await test('abandon sans FIT : aucune échéance ni référence fabriquée',async()=>{const register=add(a.register,{action:'abort-attempt',explicit:true,planId:a.planId,reasonCode:'missing-fit',now:ms+1000});const r=await reviewHistoricalReferences({...args,register});return r.latestCompleted===null&&r.rows[0].originalStatus==='no-fit-attached'&&r.recordedReviewDate===null});
 await test('historique vide : état inconnu',async()=>{const r=await reviewHistoricalReferences({...args,register:emptyLifecycle()});return r.latestCompleted===null&&r.fixtureReviewDue===null});
 await test('historique futur refusé',()=>reject(()=>reviewHistoricalReferences({...args,now:ms})));
 await test('annulation sans résultat',async()=>{let active=true;return reject(()=>reviewHistoricalReferences({...args,active:()=>active,resolveOriginal:async()=>{active=false;return a.raw}}))});
 await test('source inchangée et diagnostic sans valeurs privées',async()=>{const s=JSON.stringify(args.register),r=await reviewHistoricalReferences(args),p=publicSummary(r);return s===JSON.stringify(args.register)&&!JSON.stringify(p).includes('190')&&!JSON.stringify(p).includes(a.expectedHash)&&!p.historyModified&&!p.privateValuesExported});
 await test('mode réel interdit',()=>reject(()=>reviewHistoricalReferences({...args,mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
