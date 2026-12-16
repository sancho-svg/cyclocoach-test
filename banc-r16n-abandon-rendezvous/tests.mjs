import {previewBinarySettlement,publicSummary} from '../banc-r16j-raccordement-fit/bridge.mjs';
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
import {sixMonthsAfter} from '../banc-r14a-rendez-vous/appointments.mjs';
function abort(r,reasonCode='manual-stop',extra={}){
 const p=replayLifecycle(r).started;
 return add(r,{action:'abort-attempt',explicit:true,planId:p?.planId,reasonCode,now:p?.startedAt+60000,...extra});
}
function schedule(r,day,now,ready=true){
 const planning={schema:'R11Q-planning-preview-v1',asOf:day,activePrescription:false,plannedSlots:1,rows:[{date:day,slot:'candidate',status:'available',editable:true,requiresDayReview:true}]},context={schema:'R10R-training-context-v1',activePrescription:false,caution:'no-reported-alert'};
 return add(r,{action:'preview',now,planning,context,assessmentReady:ready});
}
function startAt(r,now,planId,method='power-20'){
 return add(r,{action:'start',now,planId,method,startOffsetS:method?2700:null,durationS:method?1200:null});
}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 await test('arrêt explicite sans FIT : tentative interrompue',async()=>{const a=await make(),s=replayLifecycle(abort(a.register));return s.started===null&&s.attempts[0].state==='interrupted'&&s.attempts[0].activityId===null&&!s.attempts[0].fitAttached});
 await test('FIT manquant : tentative non évaluable sans résultat',async()=>{const a=await make(),s=replayLifecycle(abort(a.register,'missing-fit'));return s.attempts[0].state==='non-evaluable'&&s.attempts[0].ftpWatts===null&&s.ledger.lastAssessment===null});
 await test('alerte de santé reste explicite et ne valide rien',async()=>{const a=await make(),s=replayLifecycle(abort(a.register,'health-warning'));return s.ledger.months[0].reason==='unwell'&&!s.attempts[0].reviewDateUpdated});
 await test('interruption navigateur conserve motif',async()=>{const a=await make();return replayLifecycle(abort(a.register,'browser-interruption')).attempts[0].reasonCode==='browser-interruption'});
 await test('séance guidée interrompue sans FIT',()=>{const r=startAt(schedule(emptyLifecycle(),date,ms-2000,false),ms-1000,'guided-no-fit',null),s=replayLifecycle(abort(r,'equipment-failure'));return s.attempts[0].kind==='guided'&&s.attempts[0].state==='interrupted'});
 await test('clôture sans consentement refusée',async()=>{const a=await make();return reject(()=>abort(a.register,'manual-stop',{explicit:false}))});
 await test('autre plan et motif inconnu refusés',async()=>{const a=await make();return await reject(()=>abort(a.register,'manual-stop',{planId:'wrong'}))&&await reject(()=>abort(a.register,'invented'))});
 await test('seconde clôture refusée',async()=>{const a=await make(),r=abort(a.register);return reject(()=>abort(r,'manual-stop',{now:ms+120000,planId:a.planId}))});
 await test('FIT tardif ne clôture pas à nouveau tentative abandonnée',async()=>{const a=await make(),r=abort(a.register);return reject(()=>previewBinarySettlement({...a,register:r,expectedRevision:r.revision}))});
 await test('aucune nouvelle tentative automatique dans le même mois',async()=>{const a=await make(),r=abort(a.register),s=schedule(r,date,ms+120000);return reject(()=>startAt(s,ms+121000,'retry'))});
 await test('échéance précédente conservée après tentative interrompue',async()=>{const a=await make(),first=await previewBinarySettlement(a),before=replayLifecycle(first.next).ledger.lastAssessment,day=sixMonthsAfter(before.date),now=Date.parse(day+'T12:00:00Z'),r=startAt(schedule(first.next,day,now),now+1000,'next-review'),s=replayLifecycle(abort(r,'missing-fit'));return JSON.stringify(s.ledger.lastAssessment)===JSON.stringify(before)&&!s.attempts.at(-1).reviewDateUpdated});
 await test('rejeu stable sans résultat inventé',async()=>{const a=await make(),r=abort(a.register),s=replayLifecycle(r);return JSON.stringify(s)===JSON.stringify(replayLifecycle(JSON.parse(JSON.stringify(r))))&&!s.activePrescription&&!s.externalSettingsChanged});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
