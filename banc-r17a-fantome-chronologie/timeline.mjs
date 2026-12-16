// R17A — historical elapsed-clock replay, not an active navigation or race.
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
function refusal(reason){return {schema:'R17A-ghost-preflight-v1',reason,trace:null,activePrescription:false,routeFeasibilityVerified:false,primaryProvenanceVerified:false}}
export async function prepareGhost({raw,expectedHash,active=()=>true}={}){
 ck(raw instanceof ArrayBuffer&&raw.byteLength>=14&&raw.byteLength<=16*1024*1024&&/^[a-f0-9]{64}$/.test(expectedHash??'')&&active(),'invalid-input');
 const bytes=raw.slice(0);checkEnvelope(bytes);ck(await hash(bytes)===expectedHash&&active(),'hash-divergent');
 const m=readFIT(bytes),sessions=m.filter(x=>x.global===18);
 if(sessions.length!==1||classifyActivity(m).type!=='road')return refusal('not-single-road-session');
 const s=sessions[0].fields,begin=s[2],elapsedMs=s[7];
 if(!Number.isSafeInteger(begin)||!Number.isSafeInteger(elapsedMs)||elapsedMs<1000||elapsedMs>policy.maxDurationS*1000||elapsedMs%1000!==0)return refusal('elapsed-clock-unqualified');
 const elapsed=elapsedMs/1000,rows=records(m);
 if(rows.length<2||rows.length>200000||rows[0].time!==begin||rows.at(-1).time!==begin+elapsed)return refusal('endpoint-time-unqualified');
 const points=[],gaps=[];let along=0;
 for(let i=0;i<rows.length;i++){
  if(i%1024===0)ck(active(),'interrupted');
  const p=rows[i];if(!Number.isSafeInteger(p.time)||!pos(p))return refusal('gps-or-timestamp-unqualified');
  if(i){const a=rows[i-1],dt=p.time-a.time,d=distance(a,p);
   if(dt<=0)return refusal('time-order-unqualified');
   if(d/dt>policy.maxSegmentSpeedMps)return refusal('position-jump');
   along+=d;if(dt>policy.maxInterpolationS)gaps.push({from:a.time-begin,to:p.time-begin});
  }
  points.push({elapsedS:p.time-begin,lat:p.lat,lon:p.lon,alongM:along});
 }
 if(along<policy.minDistanceM||!range(s[9]/100,policy.minDistanceM,300000)||Math.abs(along/(s[9]/100)-1)>.15)return refusal('distance-unqualified');
 const gate=chooseWindows(m),strict=gate.strict===true;
 ck(active(),'interrupted');
 return {schema:'R17A-ghost-preflight-v1',reason:gaps.length?'timeline-gaps':'elapsed-replay-candidate',trace:{schema:'R17A-ordered-trace-v1',activityId:expectedHash,elapsedS:elapsed,lengthM:along,points,gaps,clock:'elapsed',timerStrict:strict,timerS:strict?s[8]/1000:null,pauseS:strict?elapsed-s[8]/1000:null},activePrescription:false,routeFeasibilityVerified:false,primaryProvenanceVerified:false,fullElapsedReplayCandidate:gaps.length===0,originalModified:false};
}
export function ghostAt(trace,elapsedS){
 ck(trace?.schema==='R17A-ordered-trace-v1'&&Array.isArray(trace.points)&&trace.points.length>=2&&finite(elapsedS),'invalid-replay');
 if(elapsedS<0)return {status:'not-started',position:null};
 if(elapsedS>trace.elapsedS)return {status:'finished',position:null};
 const p=trace.points;let lo=0,hi=p.length-1;
 while(lo<hi){const mid=Math.floor((lo+hi)/2);if(p[mid].elapsedS<elapsedS)lo=mid+1;else hi=mid}
 const b=p[lo];if(b.elapsedS===elapsedS)return {status:'recorded',position:{lat:b.lat,lon:b.lon,alongM:b.alongM}};
 const a=p[lo-1],dt=b.elapsedS-a.elapsedS;
 if(dt>policy.maxInterpolationS)return {status:'unqualified-gap',position:null};
 const f=(elapsedS-a.elapsedS)/dt,dl=((b.lon-a.lon+540)%360)-180;
 return {status:'interpolated',position:{lat:a.lat+f*(b.lat-a.lat),lon:((a.lon+f*dl+540)%360)-180,alongM:a.alongM+f*(b.alongM-a.alongM)}};
}
export function publicSummary(r){return {schema:r.schema,reason:r.reason,traceAvailable:!!r.trace,points:r.trace?.points.length??0,gaps:r.trace?.gaps.length??0,timerStrict:r.trace?.timerStrict??false,fullElapsedReplayCandidate:r.fullElapsedReplayCandidate===true,activePrescription:false,routeFeasibilityVerified:false,primaryProvenanceVerified:false,privateValuesExported:false}}
