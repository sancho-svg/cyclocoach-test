// R16K — replay phase timing evidence for a prospective assessment fixture.
// The log is synthetic; it cannot establish real clock or sensor authenticity.
import {replayLifecycle} from '../banc-r16d-cycle-rendezvous/lifecycle.mjs';
import {previewBinarySettlement} from '../banc-r16j-raccordement-fit/bridge.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b,E=631065600000;
export function inspectPhaseTrace({trace,started,fitStart,now}={}){
 ck(started?.kind==='ftp-review'&&int(started.startedAt,0,now)&&int(fitStart,0,now)&&int(started.startOffsetS,600,86400)&&started.durationS===1200,'invalid-started-plan');
 const base={schema:'R16K-phase-trace-v1',qualifiedInFixture:false,reason:null,realClockProof:false,realProtocolProof:false,realSensorProof:false,simulation:true};
 const block=reason=>({...base,reason});
 if(trace?.source!=='simulation-fixture'||trace.planId!==started.planId||trace.openedAt!==started.startedAt||!Array.isArray(trace.frames)||trace.frames.length<3||trace.frames.length>100000)return block('trace-unbound');
 const boundary=started.startOffsetS*1000,total=boundary+1200000,frames=trace.frames,first=frames[0],last=frames.at(-1);
 if(!int(first.mono,0,Number.MAX_SAFE_INTEGER)||first.wall!==fitStart||fitStart<started.startedAt||fitStart-started.startedAt>4000||first.event!=='start')return block('start-unqualified');
 let seenBoundary=false;
 for(let i=0;i<frames.length;i++){
  const f=frames[i],elapsed=f.mono-first.mono;
  if(!int(f.mono,first.mono,Number.MAX_SAFE_INTEGER)||!int(f.wall,fitStart,now)||!int(elapsed,0,total)||Math.abs(f.wall-fitStart-elapsed)>1000)return block('clock-divergent');
  if(i&&(!int(f.mono-frames[i-1].mono,1,4000)||f.wall<=frames[i-1].wall||f.wall-frames[i-1].wall>5000))return block('trace-gap');
  if(f.event!==(i===0?'start':i===frames.length-1?'finish':'tick'))return block('interruption-or-event-mismatch');
  const role=elapsed<boundary?'warmup':elapsed<total?'assessment':'assessment-end';
  if(f.phase!==role)return block('phase-mismatch');
  if(elapsed===boundary)seenBoundary=true;
 }
 if(!seenBoundary||last.mono-first.mono!==total||last.wall!==fitStart+total)return block('fixed-boundary-missing');
 return {...base,qualifiedInFixture:true,reason:'continuous-fixture-trace'};
}
export async function previewTraceBoundSettlement(args){
 ck(args?.mode==='simulation'&&args.raw instanceof ArrayBuffer&&args.active?.()!==false,'simulation-required');
 const p=replayLifecycle(args.register).started;ck(p&&p.planId===args.planId,'start-mismatch');
 const bytes=args.raw.slice(0);checkEnvelope(bytes);
 ck(await hash(bytes)===args.expectedHash&&args.active?.()!==false,'hash-or-interruption');
 const m=readFIT(bytes),s=m.filter(x=>x.global===18);ck(s.length===1&&int(s[0].fields[2],0,0x7fffffff),'session-invalid');
 const trace=inspectPhaseTrace({trace:args.trace,started:p,fitStart:E+s[0].fields[2]*1000,now:args.now});
 if(!trace.qualifiedInFixture)return {schema:'R16K-trace-settlement-v1',status:'review-required',trace,next:null,simulation:true,realHistoryUpdated:false,activePrescription:false};
 // Do not accept the caller's phaseHistoryVerified flag: derive fixture-only
 // qualification here. All other outcome and provenance checks stay in R16J/R14W.
 const r=await previewBinarySettlement({...args,raw:bytes,outcome:{...args.outcome,phaseHistoryVerified:args.outcome?.phaseHistoryVerified!==false}});
 return {schema:'R16K-trace-settlement-v1',status:r.status,trace,settlement:r,next:r.next,simulation:true,realHistoryUpdated:false,activePrescription:false};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,traceQualifiedInFixture:r.trace.qualifiedInFixture,traceReason:r.trace.reason,realClockProof:false,realProtocolProof:false,realHistoryUpdated:false,activePrescription:false,privateValuesExported:false,simulation:true}}
