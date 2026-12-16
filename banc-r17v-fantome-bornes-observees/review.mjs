// R17V — candidate review for the actually recorded route, not a full-session replay.
// No cropping of original FIT, no synthetic GPS, no actual navigation or automatic selection.
import {records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {distance} from '../banc-r17a-fantome-chronologie/timeline.mjs';
import {inspectStopIntervals} from '../banc-r17t-fantome-intervalles-arrets/intervals.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},finite=Number.isFinite,integer=Number.isSafeInteger,range=(v,a,b)=>finite(v)&&v>=a&&v<=b;
const gps=p=>range(p.lat,-90,90)&&range(p.lon,-180,180)&&!(p.lat===0&&p.lon===0);
export const policy=Object.freeze({boundaryMs:5000,boundaryDistanceM:20,maxGapS:5,minLengthM:1000,maxSpeedMps:35,motionDistanceM:2,motionKmh:1.8,thresholdS:60});
export function reviewObservedRoute(messages,{active=()=>true}={}){
 const fail=(reason,diagnostics={})=>({schema:'R17V-observed-review-v1',status:'not-qualified',reason,diagnostics,trace:null,fullSessionReplayProven:false,referenceApproved:false,activePrescription:false});
 ck(active(),'interrupted');
 const t=inspectStopIntervals(messages,{active}),sessions=messages.filter(m=>m.global===18);
 if(sessions.length!==1||classifyActivity(messages).type!=='road')return fail('road-session-required');
 if(t.status!=='no-long-timer-stop-observed')return fail('long-stop-or-timer-uncertainty');
 const s=sessions[0].fields,rows=records(messages);let first=-1,last=-1,previous=null;
 if(rows.length<2||rows.length>200000)return fail('records-unqualified');
 for(let i=0;i<rows.length;i++){
  if(i%1024===0)ck(active(),'interrupted');
  const r=rows[i];if(!integer(r.time)||previous!==null&&r.time<=previous)return fail('record-clock-unqualified');
  previous=r.time;
  if(gps(r)){if(first<0)first=i;last=i}
  else if(r.lat!==null&&r.lon!==null)return fail('invalid-coordinate');
 }
 if(first<0||last<=first)return fail('insufficient-gps');
 const a=rows[first],b=rows[last],startOffsetMs=(a.time-s[2])*1000,endOffsetMs=(b.time-s[2])*1000-s[7],declaredDistance=s[9]/100;
 if(startOffsetMs < -1000||endOffsetMs > 1000||Math.abs(startOffsetMs)>policy.boundaryMs||Math.abs(endOffsetMs)>policy.boundaryMs)return fail('boundary-time');
 if(!range(declaredDistance,policy.minLengthM,300000)||!range(a.distance,0,policy.boundaryDistanceM)||!range(b.distance,0,declaredDistance+policy.boundaryDistanceM)||Math.abs(declaredDistance-b.distance)>policy.boundaryDistanceM)return fail('boundary-distance');
 let along=0,maxWithoutMovementS=0,lastMovement=a.time,uncertainIntervals=0;
 const points=[{elapsedS:0,lat:a.lat,lon:a.lon,alongM:0}],gaps=[];
 for(let i=first+1;i<=last;i++){
  if(i%1024===0)ck(active(),'interrupted');
  const p=rows[i],q=rows[i-1];if(!gps(p))return fail('interior-coordinate-missing');
  const dt=p.time-q.time,d=distance(p,q);if(dt>policy.maxGapS)return fail('long-gps-gap');
  if(dt>1)gaps.push({fromS:q.time-a.time,toS:p.time-a.time});
  if(d/dt>policy.maxSpeedMps)return fail('position-jump');
  if(!range(p.distance,0,declaredDistance+policy.boundaryDistanceM)||!range(q.distance,0,declaredDistance+policy.boundaryDistanceM)||p.distance<q.distance)return fail('distance-record-unqualified');
  along+=d;
  // A movement witness needs agreement of independent recorded channels. It is not physical proof.
  const moving=d>=policy.motionDistanceM&&p.distance-q.distance>=policy.motionDistanceM&&range(p.speed,policy.motionKmh,126)&&range(q.speed,policy.motionKmh,126);
  maxWithoutMovementS=Math.max(maxWithoutMovementS,p.time-lastMovement);
  if(moving)lastMovement=p.time;else uncertainIntervals++;
  points.push({elapsedS:p.time-a.time,lat:p.lat,lon:p.lon,alongM:along});
 }
 if(along<policy.minLengthM||b.distance<=a.distance||Math.abs(along/(b.distance-a.distance)-1)>.15)return fail('geometry-distance-divergent');
 const diagnostics={startOffsetMs,endOffsetMs,unobservedBoundaryDistanceM:a.distance+Math.abs(declaredDistance-b.distance),maxWithoutMovementS,uncertainIntervals};
 // Allow only a descriptive candidate, not an assertion that the rider never paused.
 if(maxWithoutMovementS>=policy.thresholdS)return fail('long-stop-or-motion-uncertainty',diagnostics);
 ck(active(),'interrupted');
 return {schema:'R17V-observed-review-v1',status:'observed-section-candidate',reason:'bounded-observed-section',diagnostics,trace:{schema:'R17V-observed-section-v1',clock:'elapsed-between-observed-gps-fixes',points,gaps,lengthM:along,elapsedS:b.time-a.time,declaredElapsedMs:s[7],startOffsetMs,endOffsetMs},fullSessionReplayProven:false,physicalAbsenceOfLongStopsProven:false,referenceApproved:false,routeFeasibilityVerified:false,requiresExplicitObservedBoundaryReview:true,originalModified:false,activePrescription:false};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,reason:r.reason,traceAvailable:!!r.trace,fullSessionReplayProven:false,referenceApproved:false,activePrescription:false,privateValuesExported:false}}
