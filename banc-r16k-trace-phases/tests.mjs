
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
import {previewTraceBoundSettlement,publicSummary} from './trace.mjs';
function attach(a){
 const p=replayLifecycle(a.register).started,total=(p.startOffsetS+p.durationS)*1000,boundary=p.startOffsetS*1000,frames=[];
 for(let e=0;e<=total;e+=1000)frames.push({mono:10000+e,wall:ms+e,event:e===0?'start':e===total?'finish':'tick',phase:e<boundary?'warmup':e<total?'assessment':'assessment-end'});
 return {...a,trace:{source:'simulation-fixture',planId:p.planId,openedAt:p.startedAt,frames}};
}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const run=a=>previewTraceBoundSettlement(a);
 await test('trace continue liée au FIT et règlement rejouable',async()=>{const r=await run(attach(await make()));return r.trace.qualifiedInFixture&&r.status==='fixture-settled'&&replayLifecycle(r.next).attempts[0].ftpWatts===190});
 await test('référence route liée à trace sans watts',async()=>{const r=await run(attach(await makeRoad()));return r.status==='fixture-settled'&&replayLifecycle(r.next).attempts[0].ftpWatts===null});
 await test('drapeau de phases seul ne remplace pas journal',async()=>{const a=await make(),r=await run(a);return r.status==='review-required'&&r.next===null});
 await test('drapeau de phases dérivé de trace en simulation',async()=>{const a=attach(await make());delete a.outcome.phaseHistoryVerified;const r=await run(a);a.outcome.phaseHistoryVerified=false;const contradicted=await run(a);return r.status==='fixture-settled'&&replayLifecycle(contradicted.next).attempts[0].state==='non-evaluable'});
 await test('trou de chronométrage refusé',async()=>{const a=attach(await make());a.trace.frames.splice(100,5);return (await run(a)).trace.reason==='trace-gap'});
 await test('saut horloge civile refusé',async()=>{const a=attach(await make());a.trace.frames[100].wall+=10000;return (await run(a)).trace.reason==='clock-divergent'});
 await test('phase erronée refusée',async()=>{const a=attach(await make());a.trace.frames[3000].phase='warmup';return (await run(a)).trace.reason==='phase-mismatch'});
 await test('borne exacte du test requise',async()=>{const a=attach(await make());a.trace.frames.splice(2700,1);return (await run(a)).trace.reason==='fixed-boundary-missing'});
 await test('pause non assimilée à effort continu',async()=>{const a=attach(await make());a.trace.frames[3000].event='pause';return (await run(a)).trace.reason==='interruption-or-event-mismatch'});
 await test('trace étrangère refusée',async()=>{const a=attach(await make());a.trace.planId='other';return (await run(a)).trace.reason==='trace-unbound'});
 await test('interruption déclarée reste interruption même trace complète',async()=>{const a=attach(await make());a.outcome.interrupted=true;const r=await run(a);return replayLifecycle(r.next).attempts[0].state==='interrupted'});
 await test('aucune preuve réelle ni valeur privée exportée',async()=>{const a=attach(await make()),r=await run(a),p=publicSummary(r);return !p.realClockProof&&!p.realProtocolProof&&!p.realHistoryUpdated&&!JSON.stringify(p).includes(a.expectedHash)&&!Object.hasOwn(p,'frames')});
 await test('mode réel refusé',async()=>{const a=attach(await make());return reject(()=>run({...a,mode:'live'}))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
