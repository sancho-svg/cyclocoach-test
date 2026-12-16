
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
import {reviewOriginals,publicSummary} from './originals.mjs';
async function settled(a){
 const r=await previewTraceBoundSettlement({...a,trace:a.recorderResult.trace});
 const event={...r.next.events.at(-1),tracePolicy:'R16M-prospective-fixture-v1',phaseTrace:a.recorderResult.trace};
 return {...a.register,revision:a.register.revision+1,events:[...a.register.events,event]};
}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const a=record(await make()),register=await settled(a);
 const args={mode:'simulation',register,resolveOriginal:async id=>id===a.expectedHash?a.raw:null};
 await test('original binaire correspondant aux messages archivés',async()=>{const r=await reviewOriginals(args);return r.allAttachedAssessmentOriginalsMatch&&r.attachedAssessments===1&&!r.realProtocolProof});
 await test('original absent signalé, aucune recherche approximative',async()=>{let calls=0;const r=await reviewOriginals({...args,resolveOriginal:async id=>{calls++;return null}});return calls===1&&r.rows[0].status==='original-unavailable'&&!r.allAttachedAssessmentOriginalsMatch});
 await test('autre FIT intègre refusé par empreinte',async()=>{const b=await make({power:201}),r=await reviewOriginals({...args,resolveOriginal:async()=>b.raw});return r.rows[0].status==='original-hash-divergent'});
 await test('binaire modifié refusé',async()=>{const b=a.raw.slice(0);new Uint8Array(b)[20]^=1;return (await reviewOriginals({...args,resolveOriginal:async()=>b})).rows[0].status==='original-hash-divergent'});
 await test('messages archivés divergents détectés malgré FIT intact',async()=>{const r=structuredClone(register),e=r.events.at(-1);e.assessment.messages.find(x=>x.global===20).fields[3]=131;const v=await reviewOriginals({...args,register:r});return v.rows[0].status==='recorded-messages-divergent'&&!v.allAttachedAssessmentOriginalsMatch});
 await test('référence route sans watts contrôlée',async()=>{const b=record(await makeRoad()),r=await settled(b),v=await reviewOriginals({mode:'simulation',register:r,resolveOriginal:async()=>b.raw});return v.allAttachedAssessmentOriginalsMatch&&!v.resultsModified});
 await test('tentative sans FIT ne devient pas originale vérifiée',async()=>{const r=add(a.register,{action:'abort-attempt',explicit:true,planId:a.planId,reasonCode:'missing-fit',now:ms+1000});let calls=0;const v=await reviewOriginals({...args,register:r,resolveOriginal:async()=>{calls++;return null}});return calls===0&&v.rows[0].status==='no-fit-attached'&&!v.allAttachedAssessmentOriginalsMatch});
 await test('registre modifié pendant lecture refusé',async()=>{const r=structuredClone(register);return reject(()=>reviewOriginals({...args,register:r,resolveOriginal:async()=>{r.events.push({});return a.raw}}))});
 await test('interruption refuse tout résultat partiel',async()=>{let active=true;return reject(()=>reviewOriginals({...args,active:()=>active,resolveOriginal:async()=>{active=false;return a.raw}}))});
 await test('sources intactes et diagnostic sans identifiants',async()=>{const s=JSON.stringify(register),r=await reviewOriginals(args),p=publicSummary(r);return s===JSON.stringify(register)&&!JSON.stringify(p).includes(a.expectedHash)&&!JSON.stringify(p).includes(a.planId)&&!p.resultsModified});
 await test('mode réel interdit',()=>reject(()=>reviewOriginals({...args,mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
