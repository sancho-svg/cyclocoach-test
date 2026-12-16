// R17L — distinguish declared millisecond duration from recorded GPS clock.
// Preserve all recorded coordinates in their original order. Never bridge long gaps.
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},finite=Number.isFinite,range=(x,a,b)=>finite(x)&&x>=a&&x<=b,rad=x=>x*Math.PI/180;
export const policy=Object.freeze({maxInterpolationS:5,maxSegmentSpeedMps:35,maxDurationS:86400,minDistanceM:1000});
export function distance(a,b){const x=Math.sin(rad(b.lat-a.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(b.lon-a.lon)/2)**2;return 12742000*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x))))}
const pos=p=>range(p.lat,-90,90)&&range(p.lon,-180,180)&&!(p.lat===0&&p.lon===0);
function refusal(reason){return {schema:'R17L-ghost-preflight-v1',reason,trace:null,activePrescription:false,routeFeasibilityVerified:false,primaryProvenanceVerified:false}}
export async function prepareObservedGhost({raw,expectedHash,active=()=>true}={}){
 ck(raw instanceof ArrayBuffer&&raw.byteLength>=14&&raw.byteLength<=16*1024*1024&&/^[a-f0-9]{64}$/.test(expectedHash??'')&&active(),'invalid-input');
 const bytes=raw.slice(0);checkEnvelope(bytes);ck(await hash(bytes)===expectedHash&&active(),'hash-divergent');
 const m=readFIT(bytes),sessions=m.filter(x=>x.global===18);
 if(sessions.length!==1||classifyActivity(m).type!=='road')return refusal('not-single-road-session');
 const s=sessions[0].fields,begin=s[2],elapsedMs=s[7];
 if(!Number.isSafeInteger(begin)||!Number.isSafeInteger(elapsedMs)||elapsedMs<1000||elapsedMs>policy.maxDurationS*1000)return refusal('elapsed-clock-unqualified');
 const elapsed=elapsedMs/1000,rows=records(m);
 if(rows.length<2||rows.length>200000||!Number.isSafeInteger(rows[0].time)||!Number.isSafeInteger(rows.at(-1).time))return refusal('endpoint-time-unqualified');
 const first=rows[0].time,last=rows.at(-1).time,startOffsetMs=(first-begin)*1000,endOffsetMs=(last-begin)*1000-elapsedMs;
 if(Math.abs(startOffsetMs)>1000||Math.abs(endOffsetMs)>1000||last<=first)return refusal('endpoint-time-unqualified');
 const boundaryExact=startOffsetMs===0&&endOffsetMs===0;
 const points=[],gaps=[];let along=0;
 for(let i=0;i<rows.length;i++){
  if(i%1024===0)ck(active(),'interrupted');
  const p=rows[i];if(!Number.isSafeInteger(p.time)||!pos(p))return refusal('gps-or-timestamp-unqualified');
  if(i){const a=rows[i-1],dt=p.time-a.time,d=distance(a,p);
   if(dt<=0)return refusal('time-order-unqualified');
   if(d/dt>policy.maxSegmentSpeedMps)return refusal('position-jump');
   along+=d;if(dt>policy.maxInterpolationS)gaps.push({from:a.time-first,to:p.time-first});
  }
  points.push({elapsedS:p.time-first,lat:p.lat,lon:p.lon,alongM:along});
 }
 if(along<policy.minDistanceM||!range(s[9]/100,policy.minDistanceM,300000)||Math.abs(along/(s[9]/100)-1)>.15)return refusal('distance-unqualified');
 if(!Number.isSafeInteger(s[8])||s[8]<=0||s[8]>elapsedMs)return refusal('declared-timer-unqualified');
 const gate=chooseWindows(m),strict=gate.strict===true;
 ck(active(),'interrupted');
 return {schema:'R17L-ghost-preflight-v1',reason:gaps.length?'timeline-gaps':'elapsed-replay-candidate',trace:{schema:'R17L-observed-trace-v1',activityId:expectedHash,elapsedS:last-first,declaredElapsedMs:elapsedMs,startOffsetMs,endOffsetMs,boundaryExact,lengthM:along,points,gaps,clock:'observed-gps-elapsed',timerStrict:strict,timerS:strict?s[8]/1000:null,pauseS:strict?elapsed-s[8]/1000:null},activePrescription:false,routeFeasibilityVerified:false,primaryProvenanceVerified:false,observedReplayCandidate:gaps.length===0,fullSessionReplayProven:false,originalModified:false};
}

const pausePolicy=Object.freeze({stationaryMinS:10,stationaryMaxKmh:1.8,maxObservationGapS:2,maxFallbackPauseS:30,maxFallbackFraction:.02});
export function assessObservedPauses(messages,trace,{active=()=>true}={}){
 ck(trace?.schema==='R17L-observed-trace-v1'&&trace.gaps?.length===0&&active(),'qualified-trace-required');
 const rows=records(messages),s=messages.find(x=>x.global===18)?.fields;
 ck(s&&rows.length===trace.points.length&&s[7]===trace.declaredElapsedMs,'trace-divergent');
 const elapsed=trace.declaredElapsedMs/1000;
 const declared=Number.isSafeInteger(s[8])&&s[8]>0&&s[8]<=s[7]?(s[7]-s[8])/1000:null;
 const timerPause=trace.timerStrict===true&&finite(trace.pauseS)&&trace.pauseS>=0?trace.pauseS:null;
 let uncertain=0,stopped=0,run=0,longest=0;
 function flush(){if(run>=pausePolicy.stationaryMinS){stopped+=run;longest=Math.max(longest,run)}run=0}
 for(let i=1;i<rows.length;i++){
  if(i%1024===0)ck(active(),'interrupted');
  const a=rows[i-1],b=rows[i],dt=b.time-a.time;
  ck(dt>0&&a.time-rows[0].time===trace.points[i-1].elapsedS&&b.time-rows[0].time===trace.points[i].elapsedS,'time-divergent');
  const validSpeed=[a.speed,b.speed].every(v=>finite(v)&&v>=0&&v<=126);
  if(dt>pausePolicy.maxObservationGapS||!validSpeed){uncertain+=dt;flush();continue}
  const low=Math.max(a.speed,b.speed)<=pausePolicy.stationaryMaxKmh&&distance(a,b)/dt*3.6<=pausePolicy.stationaryMaxKmh;
  // Conflicting evidence does not establish movement or stationary status.
  if((Math.max(a.speed,b.speed)<=pausePolicy.stationaryMaxKmh)!==(distance(a,b)/dt*3.6<=pausePolicy.stationaryMaxKmh)){uncertain+=dt;flush();continue}
  if(low)run+=dt;else flush();
 }
 flush();ck(active(),'interrupted');
 // Summing is a conservative upper bound (the two channels may overlap).
 const upper=(timerPause??0)+stopped,limit=Math.min(pausePolicy.maxFallbackPauseS,elapsed*pausePolicy.maxFallbackFraction);
 let tier=null,reason='unquantified-pause';
 if(timerPause===0&&stopped===0&&uncertain===0){tier=1;reason='no-pause-observed-qualified-clock'}
 else if(timerPause===null&&declared===0&&stopped===0&&uncertain===0){tier=2;reason='no-pause-observed-clock-unverified'}
 else if(timerPause!==null&&uncertain===0&&upper>0&&upper<=limit){tier=3;reason='limited-quantified-pause'}
 else if(timerPause!==null&&upper>limit)reason='pause-too-large';
 if(!trace.boundaryExact&&tier===1){tier=2;reason='no-pause-observed-bounded-endpoints'}
 if(!trace.boundaryExact&&tier===3){tier=null;reason='pause-and-boundary-uncertainty'}
 return {schema:'R17L-pause-evidence-v1',boundaryExact:trace.boundaryExact,fullSessionReplayProven:false,tier,reason,timerPauseS:timerPause,declaredPauseS:declared,stationaryObservedS:stopped,longestStationaryS:longest,uncertainS:uncertain,pauseCause:'unknown',physicalAbsenceProven:false,thresholdsExperimental:true,activePrescription:false};
}
