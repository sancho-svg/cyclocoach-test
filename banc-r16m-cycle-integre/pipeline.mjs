// R16M — end-to-end fixture pipeline: recorder -> FIT qualification -> atomic result.
// The saved trace is reviewed again on read; neither a hash nor replay proves real authenticity.
import {inspectPhaseTrace,previewTraceBoundSettlement} from '../banc-r16k-trace-phases/trace.mjs';
import {replayLifecycle} from '../banc-r16d-cycle-rendezvous/lifecycle.mjs';
import {readFixture,appendFixture} from '../banc-r16e-resultats-transaction/store.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),E=631065600000;
const guard=db=>ck(/^cyclocoach-r16e-fixture-r16m-[A-Za-z0-9_-]{1,40}$/.test(db?.name??''),'dedicated-fixture-required');
export function reviewRecordedRegister(r){
 const s=replayLifecycle(r);
 for(let i=0;i<r.events.length;i++){
  const e=r.events[i];
  if(e.action!=='settle-ftp')continue;
  const before=replayLifecycle({...r,revision:i,events:r.events.slice(0,i)}),started=before.started;
  const session=e.assessment?.messages?.filter(x=>x.global===18);
  ck(e.tracePolicy==='R16M-prospective-fixture-v1'&&session?.length===1,'missing-recorded-trace');
  const trace=inspectPhaseTrace({trace:e.phaseTrace,started,fitStart:E+session[0].fields[2]*1000,now:e.now});
  ck(trace.qualifiedInFixture,'stored-trace-unqualified');
 }
 return {...s,traceReviewCompleted:true,realClockProof:false,realProtocolProof:false,binaryRehashedOnRead:false};
}
export async function inspectRecordedFixture(db){guard(db);const register=await readFixture(db);return {register,review:reviewRecordedRegister(register)}}
export async function settleRecordedFixture(db,args){
 guard(db);ck(args?.mode==='simulation'&&args.active?.()!==false,'simulation-required');
 const {register}=await inspectRecordedFixture(db);
 ck(register.revision===args.expectedRevision&&same(register,args.register),'stale-context');
 const evidence=args.recorderResult;
 ck(evidence?.state==='completed'&&evidence.simulation===true&&evidence.trace,'completed-trace-required');
 const trace=structuredClone(evidence.trace),active=args.active??(()=>true);
 const preview=await previewTraceBoundSettlement({...args,trace,active});
 if(!preview.next)return {status:'review-required',committed:false,postWriteVerified:false,reason:preview.trace?.reason??'window-unqualified',simulation:true,realHistoryUpdated:false};
 const event={...preview.next.events.at(-1),tracePolicy:'R16M-prospective-fixture-v1',phaseTrace:trace};
 const proposed={...register,revision:register.revision+1,events:[...register.events,event]};
 reviewRecordedRegister(proposed);
 const saved=await appendFixture(db,{expectedRevision:register.revision,event},{active});
 if(!saved.postWriteVerified)return {status:'committed-review-required',committed:true,postWriteVerified:false,simulation:true,realHistoryUpdated:false};
 try{
  const verified=reviewRecordedRegister(saved.register);
  ck(same(saved.register.events.slice(0,proposed.revision),proposed.events),'saved-prefix-divergent');
  return {status:'fixture-saved',committed:true,postWriteVerified:true,attemptState:verified.attempts.at(-1).state,simulation:true,realHistoryUpdated:false,activePrescription:false};
 }catch{return {status:'committed-review-required',committed:true,postWriteVerified:false,simulation:true,realHistoryUpdated:false}}
}
export function publicSummary(r){return {schema:'R16M-settlement-summary-v1',status:r.status,committed:r.committed,postWriteVerified:r.postWriteVerified,simulation:true,realHistoryUpdated:false,privateValuesExported:false,activePrescription:false}}
