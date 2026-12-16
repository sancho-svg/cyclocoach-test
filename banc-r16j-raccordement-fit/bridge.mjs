// R16J — native binary FIT to replayable assessment lifecycle, simulation only.
// A technically matching file does not establish real protocol or sensor provenance.
import {inspectTestWindow} from '../banc-r16i-fenetre-evaluation/window.mjs';
import {replayLifecycle,appendLifecycle} from '../banc-r16d-cycle-rendezvous/lifecycle.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
export async function previewBinarySettlement({mode,register,expectedRevision,raw,expectedHash,planId,meta,outcome,now,active=()=>true}={}){
 ck(mode==='simulation'&&register?.revision===expectedRevision&&active(),'simulation-or-revision-required');
 const old=replayLifecycle(register),p=old.started;
 ck(p?.kind==='ftp-review'&&p.planId===planId,'no-matching-started-assessment');
 ck(raw instanceof ArrayBuffer&&raw.byteLength<=16*1024*1024,'invalid-binary');
 const bytes=raw.slice(0);
 const preview=register.events.find(e=>e.action==='start'&&e.planId===p.planId);
 ck(preview&&preview.now===p.startedAt,'start-divergent');
 const scheduled=register.events.filter(e=>e.action==='preview'&&e.now<=p.startedAt).at(-1);
 ck(scheduled,'missing-prospective-appointment');
 const base={schema:'R16J-binary-settlement-v1',status:'review-required',next:null,window:null,simulation:true,realHistoryUpdated:false,activePrescription:false,sourceAuthenticityProven:false,externalSettingsChanged:false};
 const w=await inspectTestWindow({raw:bytes,expectedHash,plan:{source:'simulation-fixture',method:p.method,createdAt:scheduled.now,startedAt:p.startedAt,startOffsetS:p.startOffsetS,durationS:p.durationS},now,active});
 if(!w.windowQualified)return {...base,reason:w.reason,window:w};
 ck(meta?.source==='simulation-fixture'&&meta.activityId===expectedHash&&outcome?.activityId===expectedHash&&outcome.planId===p.planId,'evidence-not-bound');
 ck(active(),'interrupted');
 const assessment={mode:'simulation',messages:readFIT(bytes),plan:{id:p.planId,activityId:expectedHash,method:p.method,protocol:'ftp20-standardized-v1',startOffsetS:p.startOffsetS,durationS:p.durationS},meta:{...meta},outcome:{...outcome}};
 const event={mode:'simulation',action:'settle-ftp',now,binding:{source:'simulation-fixture',planId:p.planId,activityId:expectedHash,method:p.method,startOffsetS:p.startOffsetS,durationS:p.durationS,date:p.date,month:p.month},assessment};
 const next=appendLifecycle(register,{expectedRevision,event}),after=replayLifecycle(next);
 ck(active(),'interrupted');
 return {...base,status:'fixture-settled',reason:null,window:w,next,attemptState:after.attempts.at(-1).state};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,reason:r.reason,windowQualified:r.window?.windowQualified===true,attemptState:r.attemptState??null,simulation:true,realHistoryUpdated:false,activePrescription:false,sourceAuthenticityProven:false,privateValuesExported:false}}
