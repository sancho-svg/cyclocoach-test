// R17O — prospective reference recorder, deliberately fixture only.
// A future ordinary ride may supply a better reference; no additional training is prescribed.
// Never ask the cyclist to avoid necessary stops.
import {distance} from '../banc-r17a-fantome-chronologie/timeline.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},finite=Number.isFinite,range=(x,a,b)=>finite(x)&&x>=a&&x<=b;
export const policy=Object.freeze({maxAccuracyM:10,maxGapMs:5000,maxClockDriftMs:1000,maxSpeedMps:35,maxDurationMs:86400000,minDistanceM:1000,stationaryWindowMs:10000,stationaryRadiusM:4,maxPoints:100000});
const valid=p=>p&&Number.isSafeInteger(p.monoMs)&&p.monoMs>=0&&Number.isSafeInteger(p.wallMs)&&p.wallMs>=0&&range(p.lat,-90,90)&&range(p.lon,-180,180)&&!(p.lat===0&&p.lon===0)&&range(p.accuracy,.01,policy.maxAccuracyM);
export function createReferenceRecorder({mode,activityKind}={}){
 ck(mode==='simulation'&&activityKind==='ordinary-road','simulation-ordinary-road-required');
 let state='idle',first=null,last=null,points=[],lengthM=0,reasons=new Set(),stillAnchor=null,stillSince=null;
 function append(p){
  if(points.length>=policy.maxPoints){reasons.add('capacity');return}
  points.push({elapsedMs:p.monoMs-first.monoMs,lat:p.lat,lon:p.lon,accuracy:p.accuracy,alongM:lengthM});
 }
 function start(p,{explicit=false}={}){
  ck(state==='idle'&&explicit===true&&valid(p),'start-unqualified');
  state='recording';first={...p};last={...p};stillAnchor={...p};stillSince=p.monoMs;append(p);return status();
 }
 function observe(p){
  ck(state==='recording','not-recording');
  if(!valid(p)){reasons.add('gps-unqualified');last=null;return status()}
  if(p.monoMs-first.monoMs>policy.maxDurationMs){reasons.add('capacity');last=null;return status()}
  if(last===null){last={...p};stillAnchor={...p};stillSince=p.monoMs;return status()}
  const dt=p.monoMs-last.monoMs;
  if(dt<=0){reasons.add('nonmonotonic-clock');return status()}
  if(dt>policy.maxGapMs)reasons.add('observation-gap');
  if(Math.abs((p.wallMs-first.wallMs)-(p.monoMs-first.monoMs))>policy.maxClockDriftMs)reasons.add('clock-divergent');
  const moved=distance(p,last);
  if(moved>policy.maxSpeedMps*dt/1000+last.accuracy+p.accuracy)reasons.add('position-jump');
  if(distance(p,stillAnchor)>policy.stationaryRadiusM){stillAnchor={...p};stillSince=p.monoMs}
  else if(p.monoMs-stillSince>=policy.stationaryWindowMs)reasons.add('possible-stop');
  if(dt<=policy.maxGapMs&&moved<=policy.maxSpeedMps*dt/1000+last.accuracy+p.accuracy){lengthM+=moved;append(p)}
  last={...p};return status();
 }
 function flag(kind){ck(state==='recording'&&['manual-pause','forced-stop','browser-hidden','gps-loss','reload','user-interruption'].includes(kind),'invalid-event');reasons.add(kind);return status()}
 function finish(p,{explicit=false}={}){
  ck(state==='recording'&&explicit===true,'finish-unqualified');
  if(last===null||!valid(p))reasons.add('end-unqualified');
  else if(p.monoMs>last.monoMs)observe(p);
  else if(p.monoMs!==last.monoMs||distance(p,last)>.01||p.wallMs!==last.wallMs)reasons.add('end-unqualified');
  if(lengthM<policy.minDistanceM||points.length<2)reasons.add('insufficient-route');
  state='finished';const candidate=reasons.size===0;
  return {schema:'R17O-prospective-reference-v1',status:candidate?'fixture-candidate':'not-qualified',reasons:[...reasons],trace:candidate?{schema:'R17O-observed-reference-v1',points:structuredClone(points),durationMs:points.at(-1).elapsedMs,lengthM}:null,ordinaryRidePreserved:true,fullSessionReplayProven:false,routeFeasibilityVerified:false,primaryFitBound:false,physicalAbsenceProven:false,activePrescription:false,simulation:true};
 }
 function status(){return {state,points:points.length,possibleCandidate:state==='recording'&&reasons.size===0,activePrescription:false,simulation:true}}
 return Object.freeze({start,observe,flag,finish,status});
}
export function publicSummary(r){return {schema:r.schema,status:r.status,reasons:r.reasons,referenceCandidate:!!r.trace,ordinaryRidePreserved:r.ordinaryRidePreserved,privateValuesExported:false,activePrescription:false,simulation:true}}
