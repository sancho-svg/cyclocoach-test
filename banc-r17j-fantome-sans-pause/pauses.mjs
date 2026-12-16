// R17J — experimental preference, never a proof of physical absence of stops.
// FIT pause events and observed low-motion intervals are separate evidence channels.
import {records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {distance} from '../banc-r17a-fantome-chronologie/timeline.mjs';
const ck=(v,m)=>{if(!v)throw Error(m)},finite=Number.isFinite;
export const policy=Object.freeze({stationaryMinS:10,stationaryMaxKmh:1.8,maxObservationGapS:2,maxFallbackPauseS:30,maxFallbackFraction:.02});
export function assessPauses(messages,trace,{active=()=>true}={}){
 ck(trace?.schema==='R17A-ordered-trace-v1'&&trace.gaps?.length===0&&active(),'qualified-trace-required');
 const rows=records(messages),s=messages.find(x=>x.global===18)?.fields;
 ck(s&&rows.length===trace.points.length&&s[7]===trace.elapsedS*1000,'trace-divergent');
 const elapsed=trace.elapsedS;
 const declared=Number.isSafeInteger(s[8])&&s[8]>0&&s[8]<=s[7]?(s[7]-s[8])/1000:null;
 const timerPause=trace.timerStrict===true&&finite(trace.pauseS)&&trace.pauseS>=0?trace.pauseS:null;
 let uncertain=0,stopped=0,run=0,longest=0;
 function flush(){if(run>=policy.stationaryMinS){stopped+=run;longest=Math.max(longest,run)}run=0}
 for(let i=1;i<rows.length;i++){
  if(i%1024===0)ck(active(),'interrupted');
  const a=rows[i-1],b=rows[i],dt=b.time-a.time;
  ck(dt>0&&a.time-s[2]===trace.points[i-1].elapsedS&&b.time-s[2]===trace.points[i].elapsedS,'time-divergent');
  const validSpeed=[a.speed,b.speed].every(v=>finite(v)&&v>=0&&v<=126);
  if(dt>policy.maxObservationGapS||!validSpeed){uncertain+=dt;flush();continue}
  const low=Math.max(a.speed,b.speed)<=policy.stationaryMaxKmh&&distance(a,b)/dt*3.6<=policy.stationaryMaxKmh;
  // Conflicting evidence does not establish movement or stationary status.
  if((Math.max(a.speed,b.speed)<=policy.stationaryMaxKmh)!==(distance(a,b)/dt*3.6<=policy.stationaryMaxKmh)){uncertain+=dt;flush();continue}
  if(low)run+=dt;else flush();
 }
 flush();ck(active(),'interrupted');
 // Summing is a conservative upper bound (the two channels may overlap).
 const upper=(timerPause??0)+stopped,limit=Math.min(policy.maxFallbackPauseS,elapsed*policy.maxFallbackFraction);
 let tier=null,reason='unquantified-pause';
 if(timerPause===0&&stopped===0&&uncertain===0){tier=1;reason='no-pause-observed-qualified-clock'}
 else if(timerPause===null&&declared===0&&stopped===0&&uncertain===0){tier=2;reason='no-pause-observed-clock-unverified'}
 else if(timerPause!==null&&uncertain===0&&upper>0&&upper<=limit){tier=3;reason='limited-quantified-pause'}
 else if(timerPause!==null&&upper>limit)reason='pause-too-large';
 return {schema:'R17J-pause-evidence-v1',tier,reason,timerPauseS:timerPause,declaredPauseS:declared,stationaryObservedS:stopped,longestStationaryS:longest,uncertainS:uncertain,pauseCause:'unknown',physicalAbsenceProven:false,thresholdsExperimental:true,activePrescription:false};
}
