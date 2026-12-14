// R5: compare observed endpoints separately from the 201 sampled positions.
import {auditTrace} from '../banc-r5-gps/gps-audit.mjs';
import {inspectRoutes,compareRoutes} from '../banc-r5-parcours/routes.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const valid=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const pos=r=>valid(r.lat,-90,90)&&valid(r.lon,-180,180)&&!(r.lat===0&&r.lon===0);
const rad=x=>x*Math.PI/180;
function distance(a,b){const x=Math.sin(rad(b.lat-a.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(b.lon-a.lon)/2)**2;return 12742000*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x))));}
const guard=active=>{if(!active())throw Error('Interruption')};
export function observedTrace(rows,length,active=()=>true){
 const {info,retry}=auditTrace(rows,length,active);let end=retry.samples[200],endpointMode=end?'exact':'unavailable';
 if(!end&&info.lengthAccepted&&!info.nonMonotonic&&info.retry.thresholdMet&&info.retry.startCovered&&info.lastUsable.side==='below'&&['within-1m','1-to-10m'].includes(info.lastUsable.band)){
  const counts=new Map();let lastGps=null;for(const r of rows){if(Number.isSafeInteger(r.time))counts.set(r.time,(counts.get(r.time)||0)+1);if(pos(r)&&valid(r.distance,0,3e8))lastGps=r.distance;}
  for(let i=rows.length-2;i>=0;i--){if(i%4096===0)guard(active);const a=rows[i],b=rows[i+1],dx=b.distance-a.distance,dt=b.time-a.time;
   if(!pos(a)||!pos(b)||!valid(a.distance,0,length)||!valid(b.distance,0,length)||!valid(dx,.000001,100)||!Number.isSafeInteger(a.time)||!Number.isSafeInteger(b.time)||counts.get(a.time)!==1||counts.get(b.time)!==1||dt<1||dt>10||distance(a,b)>Math.min(100,dx*2+15))continue;
   if(b.distance===lastGps&&length-b.distance>0&&length-b.distance<=10){end={lat:b.lat,lon:b.lon};endpointMode='observed-shortfall';}break;
  }
 }
 guard(active);return {...retry,end,endpointMode};
}
export function compareObserved(a,b){
 const base=compareRoutes(a,b);if(a.endpointMode==='exact'&&b.endpointMode==='exact')return base;
 if(a.coverage<.95||b.coverage<.95||!a.samples[0]||!b.samples[0]||!a.end||!b.end)return base;
 if(Math.abs(a.length-b.length)/Math.max(a.length,b.length)>.05)return {...base,status:'length-different'};
 function match(reverse){let close=0,paired=0;for(let i=0;i<201;i++){const x=a.samples[i],y=b.samples[reverse?200-i:i];if(x&&y){paired++;if(distance(x,y)<=35)close++;}}
  return paired>=191&&close>=191&&distance(a.samples[0],reverse?b.end:b.samples[0])<=35&&distance(a.end,reverse?b.samples[0]:b.end)<=35;}
 const f=match(false),r=match(true);return {...base,status:f&&r?'direction-ambiguous':f?'similar-ordered-trace':r?'similar-reversed-trace':'no-match-at-pilot-threshold',sameDirectionCandidate:f&&!r,reverseDirectionCandidate:r&&!f};
}
export async function inspectArrival(files,{active=()=>true}={}){
 guard(active);if(!Array.isArray(files)||files.length!==2)throw Error('Deux FIT requis');const inputs=files.map(b=>b.slice()),v=await inspectRoutes(inputs,{active});let traces=[],route=v.route;
 if(v.synthesis.reports.every(r=>r.roadEligible)){traces=inputs.map(b=>{const m=readFIT(b.buffer),s=m.find(x=>x.global===18).fields;return {start:s[2],trace:observedTrace(records(m),s[9]/100,active)};}).sort((a,b)=>a.start-b.start).map(x=>x.trace);route=compareObserved(...traces);}
 guard(active);return {ok:true,files:2,allCrcVerified:v.synthesis.reports.every(r=>r.preview.crcVerified),comparisonAvailable:!!v.synthesis.comparison?.common.length,originalStatus:v.route.status,...route,traces:traces.map(t=>({endpointMode:t.endpointMode,missingSamples:201-t.samples.filter(Boolean).length,thresholdMet:t.coverage>=.95})),progressionProven:false,learningEligible:false,persisted:false};
}
