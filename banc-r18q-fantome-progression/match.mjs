// R18Q: conservative, ordered elapsed-clock matching in simulation only.
// No active navigation, no reference approval, no victory, no route rewriting.
import {distance,ghostAt,prepareGhost} from '../banc-r17a-fantome-chronologie/timeline.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {inspectStopIntervals} from '../banc-r17t-fantome-intervalles-arrets/intervals.mjs';
const ck=(b,m)=>{if(!b)throw Error(m)},finite=Number.isFinite,rad=x=>x*Math.PI/180;
const pos=p=>finite(p?.lat)&&finite(p?.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180&&!(p.lat===0&&p.lon===0);
export const policy=Object.freeze({accuracyM:12,maxCrossM:18,startM:12,finishM:12,maxStepS:5,recoverS:15,maxSpeedMps:35,backtrackM:5,ambiguityM:20,confirmationCount:2,maxReferenceGapS:5});
const wrap=x=>((x+540)%360)-180;
const point=(p)=>({lat:p.lat,lon:p.lon,alongM:p.alongM,elapsedS:p.elapsedS});
function lower(p,x){let l=0,h=p.length;while(l<h){const m=(l+h)>>1;if(p[m].alongM<x)l=m+1;else h=m}return l}
function reference(input){
 ck(input?.schema==='R17A-ordered-trace-v1'&&input.clock==='elapsed'&&input.timerStrict===true&&input.pauseS===0&&Array.isArray(input.gaps)&&input.gaps.length===0,'reference-ineligible');
 ck(Array.isArray(input.points)&&input.points.length>=2&&input.points.length<=200000&&finite(input.elapsedS)&&input.elapsedS>0&&input.elapsedS<=86400,'reference-ineligible');
 const p=input.points.map(point),last=p.at(-1);
 ck(p[0].alongM===0&&p[0].elapsedS===0&&last.alongM===input.lengthM&&last.elapsedS===input.elapsedS&&last.alongM>=1000,'reference-bounds');
 for(let i=0;i<p.length;i++){
  const b=p[i];ck(pos(b)&&finite(b.elapsedS)&&finite(b.alongM),'reference-point');
  if(i){const a=p[i-1],dt=b.elapsedS-a.elapsedS,ds=b.alongM-a.alongM;
   // Stationary or non-invertible progress is deliberately excluded from this first simulator.
   ck(dt>0&&dt<=policy.maxReferenceGapS&&ds>0&&ds/dt<=policy.maxSpeedMps&&Math.abs(ds-distance(a,b))<=.05,'reference-segment');
  }
 }
 return {schema:input.schema,elapsedS:input.elapsedS,lengthM:input.lengthM,points:p};
}
function project(a,b,g){
 // Local equirectangular projection on individually short, prevalidated segments.
 const cos=Math.cos(rad(g.lat)),k=111194.9266;
 const ax=wrap(a.lon-g.lon)*cos*k,ay=(a.lat-g.lat)*k,bx=wrap(b.lon-g.lon)*cos*k,by=(b.lat-g.lat)*k,dx=bx-ax,dy=by-ay,d2=dx*dx+dy*dy;
 if(d2<1e-8)return null;
 const f=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/d2));
 return {alongM:a.alongM+f*(b.alongM-a.alongM),elapsedS:a.elapsedS+f*(b.elapsedS-a.elapsedS),crossM:Math.hypot(ax+f*dx,ay+f*dy)};
}
function match(p,g,last,dt){
 const from=Math.max(0,last-policy.backtrackM-policy.maxCrossM),to=Math.min(p.at(-1).alongM,last+dt*policy.maxSpeedMps+Math.min(g.accuracyM,policy.accuracyM));
 const first=Math.max(0,lower(p,from)-1),end=Math.min(p.length-1,lower(p,to)+1),c=[];
 for(let i=first;i<end;i++){const q=project(p[i],p[i+1],g);if(q&&q.alongM>=from&&q.alongM<=to&&q.crossM<=Math.min(policy.maxCrossM,g.accuracyM+5))c.push(q)}
 c.sort((a,b)=>a.crossM-b.crossM||a.alongM-b.alongM);
 if(!c.length)return {reason:'no-ordered-match'};
 const best=c[0],margin=Math.max(2,g.accuracyM);
 if(c.some(q=>q.crossM<=best.crossM+margin&&(Math.abs(q.alongM-best.alongM)>policy.ambiguityM||Math.abs(q.elapsedS-best.elapsedS)>5)))return {reason:'ambiguous-match'};
 // A backwards projection is not a new qualified progress observation.
 if(best.alongM<last-.5)return {reason:'backward-or-uncertain'};
 return {best};
}
function valid(g){return pos(g)&&finite(g?.monoMs)&&g.monoMs>=0&&finite(g.accuracyM)&&g.accuracyM>0&&g.accuracyM<=policy.accuracyM&&g.fresh===true}
const hidden=(status,reason)=>({status,reason,display:null,simulationOnly:true,activePrescription:false,referenceApproved:false,officialResult:false});
export function createSimulation(input){
 const trace=reference(input),p=trace.points;let start=null,previousClock=null,lastClock=null,along=0,mode='waiting',confirm=0,historyInterrupted=false;
 function fail(reason){mode='non-comparable';return hidden(mode,reason)}
 function suspend(reason){mode='suspended';confirm=0;historyInterrupted=true;return hidden(mode,reason)}
 function begin(g){
  if(mode!=='waiting')return hidden(mode,'already-started');
  if(!valid(g)||distance(p[0],g)>policy.startM)return hidden('waiting','start-unqualified');
  start=lastClock=previousClock=g.monoMs;mode='aligning';
  return hidden(mode,'confirm-forward-progression');
 }
 function update(g){
  if(mode==='waiting'||mode==='non-comparable'||mode==='complete')return hidden(mode,'not-running');
  if(!finite(g?.monoMs)||g.monoMs<=previousClock)return fail('clock-not-monotonic');
  const step=(g.monoMs-previousClock)/1000;previousClock=g.monoMs;
  const since=(g.monoMs-lastClock)/1000;
  if(since>policy.recoverS)return fail('continuity-unverified');
  if(!valid(g)||g.detour===true||g.unsafe===true)return g.detour===true?fail('detour'):suspend('gps-or-safety-unqualified');
  if(step>policy.maxStepS)return suspend('observation-gap');
  const q=match(p,g,along,since);if(!q.best)return suspend(q.reason);
  const old=along;along=Math.max(along,q.best.alongM);lastClock=g.monoMs;
  if(along-old>.5)confirm++;else confirm=0;
  if(mode!=='tracking'&&confirm<policy.confirmationCount)return hidden(mode,'confirm-forward-progression');
  mode='tracking';
  const elapsed=(g.monoMs-start)/1000,ghost=ghostAt(trace,elapsed);
  // A positive delta denotes advance: the reference took more elapsed time at this progress.
  const advanceS=q.best.elapsedS-elapsed;
  const display={alongM:along,advanceS,referenceElapsedS:q.best.elapsedS,currentElapsedS:elapsed,ghostPosition:ghost.position,ghostStatus:ghost.status,interpolation:'bounded-linear',provisional:historyInterrupted};
  if(along>=trace.lengthM-.5&&distance(g,p.at(-1))<=policy.finishM){mode='complete';return {...hidden(mode,'simulated-finish'),display:null,measuredDeltaS:advanceS,interrupted:historyInterrupted}}
  return {...hidden(mode,'ordered-match'),display};
 }
 return Object.freeze({begin,update,interrupt:()=>fail('interrupted'),state:()=>mode});
}
export async function prepareNoPauseSimulation({raw,expectedHash,active=()=>true}={}){
 ck(raw instanceof ArrayBuffer&&raw.byteLength>=14&&raw.byteLength<=16*1024*1024,'invalid-input');
 const stable=raw.slice(0);const r=await prepareGhost({raw:stable,expectedHash,active});
 if(!r.fullElapsedReplayCandidate||!r.trace?.timerStrict||r.trace.pauseS!==0)return hidden('reference-refused','strict-timeline-required');
 const stop=inspectStopIntervals(readFIT(stable),{active});
 if(stop.status!=='no-long-timer-stop-observed'||stop.motionUncertain!==false)return hidden('reference-refused','pause-evidence-insufficient');
 ck(active(),'interrupted');
 try{return {status:'simulation-ready',engine:createSimulation(r.trace),simulationOnly:true,referenceApproved:false,activePrescription:false}}
 catch{return hidden('reference-refused','non-invertible-progression')}
}
