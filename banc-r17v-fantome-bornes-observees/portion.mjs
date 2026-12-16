// R17V — candidate for a bounded observed portion, NOT the entire historical ride.
// Never reconstruct missing endpoints or grant a real exercise prescription.
import {records,readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
import {distance} from '../banc-r17a-fantome-chronologie/timeline.mjs';
import {inspectStopIntervals} from '../banc-r17t-fantome-intervalles-arrets/intervals.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},finite=Number.isFinite,integer=Number.isSafeInteger,range=(x,a,b)=>finite(x)&&x>=a&&x<=b;
const gps=p=>range(p.lat,-90,90)&&range(p.lon,-180,180)&&!(p.lat===0&&p.lon===0);
export const policy=Object.freeze({endpointMaxMs:5000,endpointDistanceMaxM:50,maxGpsGapS:5,minLengthM:1000,maxSpeedMps:35,maxDistanceMismatch:.15,maxRecords:200000});
export function inspectObservedPortion(messages,{active=()=>true}={}){
 const fail=reason=>({schema:'R17V-observed-portion-v1',status:'not-qualified',reason,trace:null,fullSessionReplayProven:false,referenceApproved:false,activePrescription:false});
 ck(active(),'interrupted');const sessions=messages.filter(m=>m.global===18);
 if(sessions.length!==1||classifyActivity(messages).type!=='road')return fail('not-single-road-session');
 const s=sessions[0].fields,begin=s[2],elapsed=s[7],declaredDistance=s[9]/100;
 if(!integer(begin)||!integer(elapsed)||elapsed<1000||elapsed>86400000||!range(declaredDistance,policy.minLengthM,300000))return fail('session-unqualified');
 const stops=inspectStopIntervals(messages,{active});
 if(stops.status!=='no-long-timer-stop-observed')return fail('long-stop-or-unqualified-clock');
 const rows=records(messages);
 if(rows.length<2||rows.length>policy.maxRecords)return fail('record-count-unqualified');
 let first=-1,last=-1,previousTime=null;
 for(let i=0;i<rows.length;i++){
  if(i%1024===0)ck(active(),'interrupted');
  const p=rows[i];if(!integer(p.time)||previousTime!==null&&p.time<=previousTime)return fail('record-time-unqualified');previousTime=p.time;
  if(gps(p)){if(first<0)first=i;last=i}
  else if(p.lat!==null&&p.lon!==null)return fail('invalid-coordinate');
 }
 if(first<0||last<=first)return fail('insufficient-gps');
 const a=rows[first],b=rows[last],startOffsetMs=(a.time-begin)*1000,endOffsetMs=elapsed-(b.time-begin)*1000;
 // A 1 s negative offset is a conditional timestamp-resolution boundary, not extra recorded route.
 if(startOffsetMs< -1000||endOffsetMs< -1000||startOffsetMs>policy.endpointMaxMs||endOffsetMs>policy.endpointMaxMs)return fail('endpoint-time-unqualified');
 if(!range(a.distance,0,policy.endpointDistanceMaxM)||!range(b.distance,0,declaredDistance+policy.endpointDistanceMaxM)||Math.abs(declaredDistance-b.distance)>policy.endpointDistanceMaxM||b.distance<=a.distance)return fail('endpoint-distance-unqualified');
 let lengthM=0;const points=[],gaps=[];
 for(let i=first;i<=last;i++){
  if(i%1024===0)ck(active(),'interrupted');
  const p=rows[i];if(!gps(p))return fail('interior-coordinate-missing');
  if(i>first){
   const q=rows[i-1],dt=p.time-q.time,d=distance(p,q);
   if(dt>policy.maxGpsGapS)return fail('long-gps-gap');
   if(d/dt>policy.maxSpeedMps)return fail('position-jump');
   if(dt>1)gaps.push({fromS:q.time-a.time,toS:p.time-a.time});
   lengthM+=d;
  }
  points.push({elapsedS:p.time-a.time,lat:p.lat,lon:p.lon,alongM:lengthM});
 }
 if(lengthM<policy.minLengthM||Math.abs(lengthM/(b.distance-a.distance)-1)>policy.maxDistanceMismatch)return fail('distance-unqualified');
 // Every recorded second is retained; no offset correction to the original FIT.
 const trace={schema:'R17V-observed-portion-trace-v1',clock:'observed-gps-elapsed',points,gaps,lengthM,elapsedS:b.time-a.time,startOffsetMs,endOffsetMs,excludedStartDistanceM:a.distance,excludedEndDistanceM:declaredDistance-b.distance,declaredElapsedMs:elapsed};
 ck(active(),'interrupted');
 return {schema:'R17V-observed-portion-v1',status:'technical-candidate',reason:'bounded-recorded-portion',trace,motionUncertain:stops.motionUncertain,timerOnlyNoLongStop:true,requiresExplicitPortionReview:true,fullSessionReplayProven:false,referenceApproved:false,routeFeasibilityVerified:false,activePrescription:false};
}
export async function inspectOriginal({raw,expectedHash,active=()=>true}={}){
 ck(raw instanceof ArrayBuffer&&raw.byteLength>=14&&raw.byteLength<=16*1024*1024&&/^[a-f0-9]{64}$/.test(expectedHash??'')&&active(),'invalid-input');
 const b=raw.slice(0);checkEnvelope(b);ck(await hash(b)===expectedHash&&active(),'hash-divergent');return inspectObservedPortion(readFIT(b),{active});
}
export function publicSummary(r){return {schema:r.schema,status:r.status,reason:r.reason,motionUncertain:r.motionUncertain??true,referenceApproved:false,fullSessionReplayProven:false,activePrescription:false,privateValuesExported:false}}
