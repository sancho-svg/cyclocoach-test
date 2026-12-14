// R5 GPS: diagnose the existing pilot gate; retry shared boundaries without relaxing thresholds.
import {inspectRoutes,sampleRoute,compareRoutes} from '../banc-r5-parcours/routes.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const valid=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const pos=r=>valid(r.lat,-90,90)&&valid(r.lon,-180,180)&&!(r.lat===0&&r.lon===0);
const rad=x=>x*Math.PI/180;
function distance(a,b){const x=Math.sin(rad(b.lat-a.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(b.lon-a.lon)/2)**2;return 12742000*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x))));}
const guard=active=>{if(!active())throw Error('Interruption')};
const band=x=>x===null?'absent':x===0?'exact':Math.abs(x)<=1?'within-1m':Math.abs(x)<=10?'1-to-10m':Math.abs(x)<=35?'10-to-35m':'over-35m';
const delta=x=>({band:band(x),side:x===null?'absent':x===0?'equal':x>0?'above':'below'});
const coverage=t=>({missingSamples:201-t.samples.filter(Boolean).length,startCovered:!!t.samples[0],endCovered:!!t.samples[200],thresholdMet:t.coverage>=.95});
export function auditTrace(rows,length,active=()=>true){
 guard(active);const previous=sampleRoute(rows,length,active),samples=Array(201).fill(null),counts=new Map();
 const rejects={outsideDeclaredDistance:0,nonIncreasingDistance:0,missingGps:0,invalidOrDuplicateTime:0,timeGap:0,distanceGap:0,gpsJump:0};
 const lengthAccepted=valid(length,1000,300000);let last=-1,nonMonotonic=false,firstGps=null,lastGps=null,usableStart=null,usableEnd=null;
 for(const r of rows){if(Number.isSafeInteger(r.time))counts.set(r.time,(counts.get(r.time)||0)+1);if(valid(r.distance,0,3e8)){if(r.distance<last)nonMonotonic=true;last=r.distance;if(pos(r)){if(firstGps===null)firstGps=r.distance;lastGps=r.distance;}}}
 if(lengthAccepted&&!nonMonotonic)for(let j=0;j<rows.length-1;j++){
  if(j%4096===0)guard(active);const a=rows[j],b=rows[j+1],dx=b.distance-a.distance,dt=b.time-a.time;
  if(!valid(a.distance,0,length)||!valid(b.distance,0,length)){rejects.outsideDeclaredDistance++;continue;}
  if(dx<=0){rejects.nonIncreasingDistance++;continue;}
  if(!pos(a)||!pos(b)){rejects.missingGps++;continue;}
  if(!Number.isSafeInteger(a.time)||!Number.isSafeInteger(b.time)||counts.get(a.time)!==1||counts.get(b.time)!==1){rejects.invalidOrDuplicateTime++;continue;}
  if(dt<1||dt>10){rejects.timeGap++;continue;}if(dx>100){rejects.distanceGap++;continue;}
  if(distance(a,b)>Math.min(100,dx*2+15)){rejects.gpsJump++;continue;}
  if(usableStart===null)usableStart=a.distance;usableEnd=b.distance;
  // Revisit a sample at a shared boundary if the preceding pair was unusable.
  for(let i=Math.max(0,Math.floor(a.distance*200/length));i<201;i++){
   const target=i*length/200;if(target>b.distance)break;if(target<a.distance||samples[i])continue;
   const f=(target-a.distance)/dx,dl=((b.lon-a.lon+540)%360)-180;samples[i]={lat:a.lat+f*(b.lat-a.lat),lon:((a.lon+f*dl+540)%360)-180};
  }
 }
 guard(active);const retry={samples,coverage:samples.filter(Boolean).length/201,length};
 const info={lengthAccepted,nonMonotonic,gpsPresent:firstGps!==null,firstGps:delta(firstGps),lastGps:delta(lastGps===null||!lengthAccepted?null:lastGps-length),firstUsable:delta(usableStart),lastUsable:delta(usableEnd===null?null:usableEnd-length),rejects,original:coverage(previous),retry:coverage(retry)};
 return {info,retry};
}
export async function inspectGps(files,{active=()=>true}={}){
 guard(active);if(!Array.isArray(files)||files.length!==2)throw Error('Deux FIT requis');const inputs=files.map(b=>b.slice()),v=await inspectRoutes(inputs,{active});
 let traces=[],retry=v.route;if(v.synthesis.reports.every(r=>r.roadEligible)){
  traces=inputs.map(b=>{const m=readFIT(b.buffer),s=m.find(x=>x.global===18).fields;return {start:s[2],...auditTrace(records(m),s[9]/100,active)};}).sort((a,b)=>a.start-b.start);
  retry=compareRoutes(traces[0].retry,traces[1].retry);
 }
 guard(active);return {ok:true,files:2,allCrcVerified:v.synthesis.reports.every(r=>r.preview.crcVerified),comparisonAvailable:!!v.synthesis.comparison?.common.length,originalStatus:v.route.status,retryStatus:retry.status,traces:traces.map(t=>t.info),routeEquivalenceProven:false,progressionProven:false,learningEligible:false,persisted:false};
}
