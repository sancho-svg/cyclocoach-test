// R16L — prospective phase recorder, isolated simulation, no exercise activation.
// Capture actual supplied clock observations, never reconstruct missing boundary frames.
import {inspectPhaseTrace} from '../banc-r16k-trace-phases/trace.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
export function createPhaseRecorder({mode,started}={}){
 ck(mode==='simulation'&&started?.kind==='ftp-review'&&typeof started.planId==='string'&&int(started.startedAt,0,4102444800000)&&int(started.startOffsetS,600,86400)&&started.durationS===1200,'invalid-fixture-plan');
 const p=structuredClone(started),boundary=p.startOffsetS*1000,total=boundary+1200000,frames=[];
 let state='idle',reason=null,first=null,last=null,seenBoundary=false;
 const view=()=>({state,reason,frameCount:frames.length,simulation:true,activePrescription:false,realClockProof:false});
 function terminate(why){state='interrupted';reason=why;return view()}
 function start({mono,wall}={}){
  ck(state==='idle','already-started');
  if(!int(mono,0,Number.MAX_SAFE_INTEGER-total)||!int(wall,p.startedAt,p.startedAt+4000))return terminate('start-unqualified');
  first={mono,wall};last=first;frames.push({...first,event:'start',phase:'warmup'});state='recording';return view();
 }
 function observe({mono,wall,phase,qualified,interruption=false}={}){
  ck(state==='recording','not-recording');
  if(interruption||qualified!==true)return terminate('observation-unqualified');
  if(!int(mono,last.mono+1,Number.MAX_SAFE_INTEGER)||!int(wall,last.wall+1,4102444800000))return terminate('clock-nonmonotonic');
  const elapsed=mono-first.mono;
  if(mono-last.mono>4000||wall-last.wall>5000)return terminate('trace-gap');
  if(Math.abs(wall-first.wall-elapsed)>1000)return terminate('clock-divergent');
  if(elapsed>total||elapsed>boundary&&!seenBoundary)return terminate('fixed-boundary-missing');
  const expected=elapsed<boundary?'warmup':elapsed<total?'assessment':'assessment-end';
  if(phase!==expected)return terminate('phase-mismatch');
  if(frames.length>=100000)return terminate('capacity-limit');
  if(elapsed===boundary)seenBoundary=true;
  if(elapsed===total&&wall!==first.wall+total)return terminate('fixed-boundary-missing');
  frames.push({mono,wall,phase,event:elapsed===total?'finish':'tick'});last={mono,wall};
  if(elapsed===total){state='completed';reason='window-recorded'}
  return view();
 }
 function interrupt(){ck(state==='recording','not-recording');return terminate('explicit-interruption')}
 function result(){
  if(state!=='completed')return {...view(),trace:null};
  const trace={source:'simulation-fixture',planId:p.planId,openedAt:p.startedAt,frames:structuredClone(frames)};
  const check=inspectPhaseTrace({trace,started:p,fitStart:first.wall,now:last.wall});
  ck(check.qualifiedInFixture,'internal-trace-divergence');
  return {...view(),trace};
 }
 return Object.freeze({start,observe,interrupt,view,result});
}
export function publicSummary(r){return {schema:'R16L-recorder-summary-v1',state:r.state,reason:r.reason,frameCount:r.frameCount,traceAvailable:!!r.trace,simulation:true,realClockProof:false,activePrescription:false,privateValuesExported:false}}
