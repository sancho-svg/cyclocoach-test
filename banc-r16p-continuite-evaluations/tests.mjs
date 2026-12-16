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
import {settleAssessment} from '../banc-r14w-resultat-ftp/settlement.mjs';
async function nextFixture(r,day,planId){
 const start=Date.parse(day+'T10:00:00Z'),t=(start-631065600000)/1000;
 const raw=referenceFixture({start:t,elapsed:3900,sub:6,grade:0,power:200}),expectedHash=await hash(raw);
 const a=await make();
 const register=startAt(schedule(r,localDay(start),start-2000),start-1000,planId);
 return {...a,register,expectedRevision:register.revision,raw,expectedHash,planId,now:start+86400000,meta:{...a.meta,activityId:expectedHash},outcome:{...a.outcome,planId,activityId:expectedHash}};
}
async function twoFailures(){
 const a=await make(),r=abort(a.register,'missing-fit');
 const b=await nextFixture(r,'2027-01-16','second-attempt');
 return abort(b.register,'manual-stop');
}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 await test('tentative sans FIT représentée sans identifiant fictif',async()=>{const a=await make(),s=replayLifecycle(abort(a.register));return s.ftpHistory.length===1&&s.ftpHistory[0].activityId===null&&s.ftpHistory[0].fitAttached===false});
 await test('nouveau test validé après tentative sans FIT',async()=>{const a=await make(),r=abort(a.register),b=await nextFixture(r,'2027-01-16','new-test'),s=replayLifecycle((await previewBinarySettlement(b)).next);return s.attempts.length===2&&s.attempts[1].ftpWatts===190&&s.ftpHistory[0].activityId===null});
 await test('deux tentatives sans FIT ne créent pas un doublon de fichier',async()=>{const r=await twoFailures(),a=await nextFixture(r,'2027-02-16','third-attempt'),s=replayLifecycle((await previewBinarySettlement(a)).next);return s.ftpHistory.length===3&&s.ftpHistory.filter(x=>x.activityId===null).length===2&&s.ledger.lastAssessment.kind==='power-derived'});
 await test('échéance recalculée seulement après nouveau résultat valide',async()=>{const a=await make(),r=abort(a.register,'missing-fit'),b=await nextFixture(r,'2027-01-16','new-test'),s=replayLifecycle((await previewBinarySettlement(b)).next);return s.ledger.lastAssessment.date==='2027-01-16'&&sixMonthsAfter(s.ledger.lastAssessment.date)==='2027-07-16'});
 await test('ancienne évaluation valable, abandon puis nouvelle évaluation',async()=>{const a=await make(),first=(await previewBinarySettlement(a)).next,day=sixMonthsAfter(replayLifecycle(first).ledger.lastAssessment.date),b=await nextFixture(first,day,'abandoned-second'),r=abort(b.register),c=await nextFixture(r,'2027-07-16','valid-third'),s=replayLifecycle((await previewBinarySettlement(c)).next);return s.attempts.length===3&&s.attempts[0].state==='completed'&&s.attempts[1].state==='interrupted'&&s.attempts[2].state==='completed'});
 await test('rejeu de la série conserve les tentatives sans FIT',async()=>{const r=await twoFailures(),s=replayLifecycle(r);return JSON.stringify(s)===JSON.stringify(replayLifecycle(JSON.parse(JSON.stringify(r))))&&s.ftpHistory.every(x=>x.activityId===null)});
 await test('identifiant de plan déjà utilisé reste interdit',async()=>{const a=await make(),r=abort(a.register);return reject(()=>nextFixture(r,'2027-01-16',a.planId))});
 await test('nouvelle évaluation invalide ne crée pas de puissance',async()=>{const a=await make(),r=abort(a.register),b=await nextFixture(r,'2027-01-16','invalid-new');b.meta.calibrationVerified=false;const s=replayLifecycle((await previewBinarySettlement(b)).next);return s.ledger.lastAssessment===null&&s.attempts.at(-1).state==='non-evaluable'});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
