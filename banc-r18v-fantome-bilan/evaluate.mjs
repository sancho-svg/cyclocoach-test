// GHOST-06 first no-pause comparison, strictly simulation. No physiological inference.
import {prepareGhost} from '../banc-r17a-fantome-chronologie/timeline.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {inspectStopIntervals} from '../banc-r17t-fantome-intervalles-arrets/intervals.mjs';
import {screenPairs} from '../banc-r18i-fantome-references-privees/geometry.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {transitionGhost} from '../banc-r18u-fantome-calendrier/calendar.mjs';
const ck=(b,m)=>{if(!b)throw Error(m)},finite=Number.isFinite,hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export const policy=Object.freeze({equalityToleranceS:2,minSensorCoverage:.95,minAdherence:.9,sections:4,maxGradeDifferencePct:1});
const protectedFields={simulationOnly:true,referenceApproved:false,routeIdentityProven:false,officialResult:false,progressPhysiologicallyProven:false,activePrescription:false,ftpChanged:false,heartZonesChanged:false,cadenceGridChanged:false};
const plain=(status,reason,extra={})=>({...protectedFields,schema:'R18V-ghost-comparison-v1',status,reason,chronometric:'non-evaluable',sportingSuccess:null,metrics:null,...extra});
const score=(a,b)=>a===null||b===null?null:b-a;
const validHR=x=>finite(x)&&x>=35&&x<=230,validCad=x=>finite(x)&&x>=15&&x<=220,validAlt=x=>finite(x)&&x>=-500&&x<=9000;
async function source(raw,id,active){
 ck(raw instanceof ArrayBuffer&&raw.byteLength>=14&&raw.byteLength<=16*1024*1024,'invalid-original');
 const bytes=raw.slice(0),prepared=await prepareGhost({raw:bytes,expectedHash:id,active}),m=readFIT(bytes),r=records(m),s=m.filter(x=>x.global===18);
 if(!prepared.fullElapsedReplayCandidate||!prepared.trace?.timerStrict||prepared.trace.pauseS!==0||s.length!==1)return null;
 const stop=inspectStopIntervals(m,{active});
 if(stop.status!=='no-long-timer-stop-observed'||stop.motionUncertain!==false)return null;
 const t=prepared.trace;
 if(t.points.length!==r.length||t.points.some((p,i)=>i&&p.alongM<=t.points[i-1].alongM))return null;
 return {trace:t,rows:r,begin:s[0].fields[2]};
}
function metrics(t,r,range,upperHR,active){
 const sections=Array.from({length:policy.sections},()=>({time:0,gpsDistance:0,hr:0,hrTime:0,cad:0,cadTime:0,inTarget:0,hrOver:0,altDelta:0,altComplete:true,uphill:true}));
 let j=0;
 for(let i=1;i<r.length;i++){
  if(i%1024===0)ck(active(),'interrupted');
  const a=t.points[i-1],b=t.points[i],p=r[i-1],q=r[i],ds=b.alongM-a.alongM,dt=b.elapsedS-a.elapsedS;
  ck(ds>0&&dt>0&&dt<=5,'trace-divergent');
  const lo=a.alongM/t.lengthM,hi=b.alongM/t.lengthM;
  while(j<sections.length&&j/policy.sections<hi){
   const f=Math.max(0,Math.min(hi,(j+1)/policy.sections)-Math.max(lo,j/policy.sections))/(hi-lo);
   if(f>0){const v=sections[j],time=dt*f,dist=ds*f;v.time+=time;v.gpsDistance+=dist;
    if(validHR(p.hr)&&validHR(q.hr)){v.hr+=(p.hr+q.hr)/2*time;v.hrTime+=time;if(Math.max(p.hr,q.hr)>upperHR)v.hrOver+=time}
    if(validCad(p.cadence)&&validCad(q.cadence)){v.cad+=(p.cadence+q.cadence)/2*time;v.cadTime+=time;if([p.cadence,q.cadence].every(x=>x>=range[0]&&x<=range[1]))v.inTarget+=time}
    if(validAlt(p.alt)&&validAlt(q.alt)){const d=q.alt-p.alt;v.altDelta+=d*f;if(d<0)v.uphill=false}else v.altComplete=false;
   }
   if((j+1)/policy.sections<=hi+1e-12)j++;else break;
  }
 }
 function summary(v){
  const meanHr=v.hrTime/v.time>=policy.minSensorCoverage?v.hr/v.hrTime:null,meanCad=v.cadTime/v.time>=policy.minSensorCoverage?v.cad/v.cadTime:null;
  const grade=v.altComplete&&v.gpsDistance>0?v.altDelta/v.gpsDistance*100:null;
  const vam=v.altComplete&&v.uphill&&v.altDelta>=10&&grade>=1&&grade<=25?v.altDelta/v.time*3600:null;
  return {elapsedS:v.time,distanceM:v.gpsDistance,speedKmh:v.gpsDistance/v.time*3.6,meanHr,meanCad,hrCoverage:v.hrTime/v.time,cadCoverage:v.cadTime/v.time,cadAdherence:meanCad===null?null:v.inTarget/v.time,hrAboveCeiling:meanHr===null?null:v.hrOver,grade,vam,vamPerHr:vam!==null&&meanHr!==null?vam/meanHr:null};
 }
 const total={time:0,gpsDistance:0,hr:0,hrTime:0,cad:0,cadTime:0,inTarget:0,hrOver:0,altDelta:0,altComplete:true,uphill:true};
 for(const v of sections){for(const k of Object.keys(total)){if(typeof total[k]==='boolean')total[k]=total[k]&&v[k];else total[k]+=v[k]}}
 ck(Math.abs(total.time-t.elapsedS)<.001&&Math.abs(total.gpsDistance-t.lengthM)<.001,'metric-coverage-divergent');
 return {total:summary(total),sections:sections.map(summary)};
}
function deltas(a,b){const climb=a.vam!==null&&b.vam!==null&&Math.abs(a.grade-b.grade)<=policy.maxGradeDifferencePct;
 return {elapsedS:score(a.elapsedS,b.elapsedS),speedKmh:score(a.speedKmh,b.speedKmh),meanHr:score(a.meanHr,b.meanHr),meanCad:score(a.meanCad,b.meanCad),vam:climb?score(a.vam,b.vam):null,vamPerHr:climb?score(a.vamPerHr,b.vamPerHr):null};
}
export async function evaluateGhost({mode,binding,referenceRaw,actualRaw,review,active=()=>true}={}){
 ck(mode==='simulation'&&binding?.source==='simulation-fixture'&&hex(binding.referenceKey)&&hex(binding.actualKey)&&binding.referenceKey!==binding.actualKey&&Array.isArray(binding.cadenceRange)&&binding.cadenceRange.length===2&&binding.cadenceRange.every(validCad)&&binding.cadenceRange[0]<=binding.cadenceRange[1]&&validHR(binding.heartCeiling)&&active(),'invalid-binding');
 binding=JSON.parse(JSON.stringify(binding));review=review?JSON.parse(JSON.stringify(review)):null;
 const a=await source(referenceRaw,binding.referenceKey,active),b=await source(actualRaw,binding.actualKey,active);
 if(!a||!b)return plain('non-evaluable','strict-no-pause-source-required');
 if(b.begin<=a.begin)return plain('non-evaluable','session-order-divergent');
 const traces=[a.trace,b.trace].map(t=>({...t,schema:'R17V-observed-section-v1'})),screen=screenPairs(traces,{active});
 const compatible={routeGeometryCandidate:screen.complete&&screen.potentialSameDirection===1,exactRouteReviewed:review?.source==='simulation-fixture'&&review.exactRouteReviewed===true&&review.sameDirection===true&&review.sameStartFinish===true,conditionsComparable:review?.source==='simulation-fixture'&&review.weatherComparable===true&&review.trafficComparable===true&&review.surfaceComparable===true&&review.effortContextComparable===true};
 const rawTimes={referenceS:a.trace.elapsedS,actualS:b.trace.elapsedS,deltaS:b.trace.elapsedS-a.trace.elapsedS,base:'elapsed-raw',neutralized:false};
 if(review?.interrupted===true||review?.safetyEvent===true||review?.detour===true)return plain('interrupted','safety-or-detour',{rawTimes,compatible});
 if(!Object.values(compatible).every(Boolean))return plain('non-evaluable','comparability-insufficient',{rawTimes,compatible});
 const x=metrics(a.trace,a.rows,binding.cadenceRange,binding.heartCeiling,active),y=metrics(b.trace,b.rows,binding.cadenceRange,binding.heartCeiling,active);
 const delta=rawTimes.deltaS,chronometric=Math.abs(delta)<=policy.equalityToleranceS?'equal':delta<0?'faster':'slower';
 // Missing samples cannot establish that the athlete remained under a ceiling.
 const completeHR=y.total.hrCoverage>=1-1e-9,completeCad=y.total.cadCoverage>=1-1e-9;
 const target=y.total.hrAboveCeiling>0||completeCad&&y.total.cadAdherence<policy.minAdherence?false:completeHR&&completeCad&&y.total.cadAdherence!==null&&y.total.hrAboveCeiling!==null?true:null;
 const metricsOut={reference:x.total,actual:y.total,delta:deltas(x.total,y.total),sections:x.sections.map((r,i)=>({section:i+1,reference:r,actual:y.sections[i],delta:deltas(r,y.sections[i])}))};
 ck(active(),'interrupted');
 return plain('evaluated','simulated-comparable',{chronometric,sportingSuccess:target,successScope:'cadence-and-heart-ceiling-fixture-only',rawTimes,compatible,metrics:metricsOut,originalsPreserved:true,efficiencyContext:'descriptive-only',noPowerInvented:true});
}
export async function settleGhost({mode,ghostLedger,monthlyLedger,expectedGhostRevision,expectedMonthlyRevision,date,history,binding,referenceRaw,actualRaw,review,active=()=>true}={}){
 ck(mode==='simulation'&&binding?.source==='simulation-fixture'&&Array.isArray(history)&&history.length<=1200,'invalid-settlement');
 ck(actualRaw instanceof ArrayBuffer&&actualRaw.byteLength>=14&&actualRaw.byteLength<=16*1024*1024,'invalid-actual');
 actualRaw=actualRaw.slice(0);const sessions=readFIT(actualRaw).filter(m=>m.global===18);
 ck(sessions.length===1&&Number.isSafeInteger(sessions[0].fields[2])&&localDay(631065600000+sessions[0].fields[2]*1000)===date,'appointment-date-divergent');
 const used=new Set(),periods=new Set();for(const h of history){ck(hex(h.actualKey)&&hex(h.referenceKey)&&!used.has(h.actualKey)&&typeof h.month==='string'&&!periods.has(h.month),'invalid-history');const r=ghostLedger.months.find(x=>x.month===h.month);ck(r?.referenceKey===h.referenceKey&&r.state===h.state&&['completed','interrupted','non-evaluable'].includes(h.state),'history-divergent');used.add(h.actualKey);periods.add(h.month)}
 ck(!used.has(binding.actualKey)&&ghostLedger.months.filter(r=>['completed','interrupted','non-evaluable'].includes(r.state)).every(r=>periods.has(r.month)),'reused-or-incomplete-history');
 const result=await evaluateGhost({mode,binding,referenceRaw,actualRaw,review,active});
 ck(active(),'interrupted');const action=result.status==='evaluated'?'complete':result.status==='interrupted'?'interrupt':'invalidate';
 const next=transitionGhost({mode,ghostLedger,monthlyLedger,expectedGhostRevision,expectedMonthlyRevision,date,referenceKey:binding.referenceKey,action,comparable:result.status==='evaluated',reason:action==='complete'?null:action==='interrupt'?'unsafe':'invalid-test'});
 const state=next.ghostLedger.months.find(r=>r.month===date.slice(0,7)).state;
 return {...next,history:[...history.map(h=>({...h})),{month:date.slice(0,7),referenceKey:binding.referenceKey,actualKey:binding.actualKey,state,chronometric:result.chronometric}],result};
}
