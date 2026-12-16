// R17M — inspect sparse GPS records without discarding evidence or inventing coordinates.
// A bounded missing endpoint is not a full-session replay proof; interior missing fixes remain gaps.
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
import {assessObservedPauses,distance} from '../banc-r17l-fantome-horloge-observee/timeline.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},finite=Number.isFinite,range=(x,a,b)=>finite(x)&&x>=a&&x<=b;
const coordinate=p=>range(p.lat,-90,90)&&range(p.lon,-180,180)&&!(p.lat===0&&p.lon===0);
export const policy=Object.freeze({endpointToleranceMs:1000,maxInterpolationS:5,minDistanceM:1000,maxSpeedMps:35});
export function inspectGpsRecords(messages,{active=()=>true}={}){
 const sessions=messages.filter(m=>m.global===18),rows=records(messages);
 const counts={records:rows.length,missingCoordinate:0,invalidCoordinate:0,missingTime:0,nonIncreasingTime:0,leadingMissing:0,trailingMissing:0,interiorMissing:0,shortGpsGap:0,longGpsGap:0,maxGpsGapS:0};
 let prevTime=null,prevFix=null,first=-1,last=-1;const good=[];
 for(let i=0;i<rows.length;i++){
  if(i%1024===0)ck(active(),'interrupted');const p=rows[i];
  const time=Number.isSafeInteger(p.time);
  if(!time)counts.missingTime++;else{if(prevTime!==null&&p.time<=prevTime)counts.nonIncreasingTime++;prevTime=p.time}
  if(p.lat===null||p.lon===null)counts.missingCoordinate++;else if(!coordinate(p))counts.invalidCoordinate++;
  if(!time||!coordinate(p))continue;
  if(first<0)first=i;last=i;
  if(prevFix){const dt=p.time-prevFix.time;if(dt>1){counts.maxGpsGapS=Math.max(counts.maxGpsGapS,dt);counts[dt>policy.maxInterpolationS?'longGpsGap':'shortGpsGap']++}}
  prevFix=p;good.push(i);
 }
 if(first>=0){counts.leadingMissing=first;counts.trailingMissing=rows.length-1-last;counts.interiorMissing=last-first+1-good.length}
 const diagnostics={...counts};
 const refusal=reason=>({reason,diagnostics,trace:null,pauseEvidence:null,observedReplayCandidate:false,fullSessionReplayProven:false,activePrescription:false});
 if(sessions.length!==1||classifyActivity(messages).type!=='road')return refusal('not-single-road-session');
 const s=sessions[0].fields;
 if(!Number.isSafeInteger(s[2])||!Number.isSafeInteger(s[7])||s[7]<1000||s[7]>86400000||!Number.isSafeInteger(s[8])||s[8]<=0||s[8]>s[7])return refusal('declared-clock-unqualified');
 if(counts.missingTime||counts.nonIncreasingTime)return refusal('record-time-unqualified');
 if(counts.invalidCoordinate)return refusal('invalid-coordinate');
 if(good.length<2)return refusal('insufficient-gps');
 const a=rows[first],b=rows[last],startOffsetMs=(a.time-s[2])*1000,endOffsetMs=(b.time-s[2])*1000-s[7];
 if(Math.abs(startOffsetMs)>policy.endpointToleranceMs||Math.abs(endOffsetMs)>policy.endpointToleranceMs||b.time<=a.time)return refusal('gps-endpoint-unqualified');
 // A gap of more than five seconds is never interpolated, whatever its probable cause.
 if(counts.longGpsGap)return refusal('long-gps-gap');
 let along=0;const points=[],gaps=[];
 for(let j=0;j<good.length;j++){
  const p=rows[good[j]];if(j){const q=rows[good[j-1]],dt=p.time-q.time,d=distance(q,p);if(dt<=0||d/dt>policy.maxSpeedMps)return refusal('position-jump');along+=d;if(dt>1)gaps.push({from:q.time-a.time,to:p.time-a.time,missingRecords:good[j]-good[j-1]-1})}
  points.push({elapsedS:p.time-a.time,lat:p.lat,lon:p.lon,alongM:along});
 }
 if(along<policy.minDistanceM||!range(s[9]/100,policy.minDistanceM,300000)||Math.abs(along/(s[9]/100)-1)>.15)return refusal('distance-unqualified');
 const gate=chooseWindows(messages),strict=gate.strict===true,boundaryExact=startOffsetMs===0&&endOffsetMs===0&&counts.leadingMissing===0&&counts.trailingMissing===0;
 // Preserve explicit missing-fix intervals, even when their duration is within the interpolation policy.
 const trace={schema:'R17M-sparse-observed-trace-v1',points,gaps,elapsedS:b.time-a.time,declaredElapsedMs:s[7],startOffsetMs,endOffsetMs,boundaryExact,lengthM:along,timerStrict:strict,timerS:strict?s[8]/1000:null,pauseS:strict?(s[7]-s[8])/1000:null,clock:'observed-gps-elapsed'};
 let evidence;
 if(counts.interiorMissing){evidence={tier:null,reason:'interior-gps-missing-motion-unverified',physicalAbsenceProven:false}}
 else {
  // Analyze only the observed interval, without rewriting the FIT or its declared duration.
  let index=-1;const subset=messages.filter(m=>m.global!==20||(++index>=first&&index<=last));
  const adapter={...trace,schema:'R17L-observed-trace-v1',gaps:[]};
  evidence=assessObservedPauses(subset,adapter,{active});
  if(!boundaryExact&&evidence.tier===1)evidence={...evidence,tier:2,reason:'no-pause-observed-bounded-endpoints'};
 }
 ck(active(),'interrupted');
 return {reason:counts.interiorMissing?'bounded-interior-gps-gaps':boundaryExact?'observed-gps-candidate':'bounded-gps-endpoints',diagnostics,trace,pauseEvidence:evidence,observedReplayCandidate:true,fullSessionReplayProven:false,activePrescription:false};
}
export async function inspectSparseGhost({raw,expectedHash,active=()=>true}={}){
 ck(raw instanceof ArrayBuffer&&raw.byteLength>=14&&raw.byteLength<=16*1024*1024&&/^[a-f0-9]{64}$/.test(expectedHash??'')&&active(),'invalid-input');
 const bytes=raw.slice(0);checkEnvelope(bytes);ck(await hash(bytes)===expectedHash&&active(),'hash-divergent');
 return inspectGpsRecords(readFIT(bytes),{active});
}
