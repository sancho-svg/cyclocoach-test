// R17T — preserve each timer-stop interval from FIT, separate from physical stop evidence.
// A timer gap is not by itself a traffic or voluntary-rest classification.
import {classifyStop} from '../banc-r17s-fantome-seuil-minute/stops.mjs';
import {analyzePauseEvidence} from '../banc-r17n-fantome-preuves-pauses/evidence.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},integer=Number.isSafeInteger;
export const policy=Object.freeze({eventBoundaryToleranceMs:1000,maximumPairs:2000});
// The quantization bound is conditional; actual timestamp rounding provenance is not established.
export function inspectStopIntervals(messages,{active=()=>true}={}){
 const fail=reason=>({schema:'R17T-stop-intervals-v1',status:'unknown',reason,episodes:[],referenceApproved:false,routeQualified:false,activePrescription:false});
 ck(active(),'interrupted');const ss=messages.filter(m=>m.global===18);
 if(ss.length!==1)return fail('session-unqualified');
 const s=ss[0].fields,begin=s[2],elapsed=s[7],timer=s[8];
 if(!integer(begin)||!integer(elapsed)||elapsed<1000||elapsed>86400000||!integer(timer)||timer<=0||timer>elapsed)return fail('clock-unqualified');
 const events=messages.filter(m=>m.global===21&&m.fields[0]===0).map(m=>m.fields);
 if(!events.length||events.length>policy.maximumPairs*2)return fail('events-unavailable');
 const windows=[];let open=null,last=-Infinity;
 for(const e of events){
  ck(active(),'interrupted');const t=e[253],type=e[1];
  if(!integer(t)||t<last||(t-begin)*1000 < -1000||(t-begin)*1000>elapsed+1000)return fail('event-clock-unqualified');
  last=t;
  if(type===0&&open===null)open=t;
  else if((type===1||type===4)&&open!==null&&t>open){windows.push([open,t]);open=null}
  else return fail('event-order-unqualified');
 }
 if(open!==null||!windows.length)return fail('incomplete-windows');
 if(Math.abs((windows[0][0]-begin)*1000)>1000||Math.abs((windows.at(-1)[1]-begin)*1000-elapsed)>1000)return fail('boundary-unqualified');
 const measuredTimer=windows.reduce((n,[a,b])=>n+(b-a)*1000,0),declared=elapsed-timer,measuredPause=windows.slice(1).reduce((n,[a],i)=>n+(a-windows[i][1])*1000,0);
 const tol=Math.min(5000,1000*windows.length);
 if(Math.abs(measuredTimer-timer)>tol||Math.abs(measuredPause-declared)>tol)return fail('duration-divergent');
 const episodes=[],counts={'ordinary-stop':0,'traffic-stop':0,'presumed-pause':0,'threshold-uncertain':0};
 for(let i=1;i<windows.length;i++){
  const startMs=(windows[i-1][1]-begin)*1000,endMs=(windows[i][0]-begin)*1000,d=endMs-startMs;
  if(d<0)return fail('overlapping-windows');
  if(d===0)continue;
  const lowerMs=Math.max(0,d-1000),upperMs=d+1000;
  if(upperMs>86400000)return fail('interval-out-of-bounds');
  const r=classifyStop({lowerMs,upperMs,source:'qualified-observation'});
  counts[r.category]++;episodes.push({...r,startMs,endMs,recordedDurationMs:d,quantizationConditional:true});
 }
 const e=analyzePauseEvidence(messages,{active});
 let status=counts['presumed-pause']?'long-timer-stop-observed':counts['threshold-uncertain']?'threshold-uncertain':'no-long-timer-stop-observed';
 // This only inventories timer stops. Stationarity while the timer runs still needs qualification.
 const motionUncertain=e.status==='unknown'||e.recordClockBad===true||e.uncertainMotionS!==0||e.stationaryObservedS>0;
 ck(active(),'interrupted');
 return {schema:'R17T-stop-intervals-v1',status,episodes,counts,quantizationConditional:true,motionUncertain,declaredPauseMs:declared,recordedPauseMs:measuredPause,routeQualified:false,referenceApproved:false,activePrescription:false};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,reason:r.reason??null,counts:r.counts??null,motionUncertain:r.motionUncertain??true,referenceApproved:false,routeQualified:false,activePrescription:false,privateValuesExported:false}}
