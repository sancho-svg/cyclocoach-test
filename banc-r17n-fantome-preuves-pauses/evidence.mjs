// R17N: independent pause evidence, even when GPS replay is refused.
// No actual route is qualified here. FIT duration precision is preserved.
import {records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {distance} from '../banc-r17a-fantome-chronologie/timeline.mjs';
const ck=(v,m)=>{if(!v)throw Error(m)},finite=Number.isFinite,integer=Number.isSafeInteger;
const gps=p=>finite(p.lat)&&finite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180&&!(p.lat===0&&p.lon===0);
export const policy=Object.freeze({boundaryToleranceMs:1000,stationarySpeedKmh:1.8,stationaryMinS:10,maxSampleGapS:2,maxEventPairs:2000});
export function analyzePauseEvidence(messages,{active=()=>true}={}){
 const sessions=messages.filter(m=>m.global===18),rows=records(messages);
 const unknown=reason=>({schema:'R17N-pause-evidence-v1',status:'unknown',reason,physicalAbsenceProven:false,routeQualified:false,activePrescription:false});
 if(sessions.length!==1)return unknown('session-unqualified');
 const s=sessions[0].fields,begin=s[2],elapsed=s[7],timer=s[8];
 if(!integer(begin)||!integer(elapsed)||elapsed<1000||elapsed>86400000||!integer(timer)||timer<=0||timer>elapsed)return unknown('declared-clock-unqualified');
 const declaredPauseMs=elapsed-timer,events=messages.filter(m=>m.global===21&&m.fields[0]===0).map(m=>m.fields),windows=[];
 let open=null,last=-Infinity,eventProblem=null;
 if(events.length>policy.maxEventPairs*2)eventProblem='too-many-events';
 else for(const e of events){
  ck(active(),'interrupted');const t=e[253],type=e[1];
  if(!integer(t)||t<last||(t-begin)*1000 < -policy.boundaryToleranceMs||(t-begin)*1000>elapsed+policy.boundaryToleranceMs){eventProblem='event-time-unqualified';break}
  last=t;
  if(type===0&&open===null)open=t;
  else if((type===1||type===4)&&open!==null&&t>open){windows.push([open,t]);open=null}
  else {eventProblem='event-order-or-type-unqualified';break}
 }
 if(!eventProblem&&(open!==null||!windows.length))eventProblem='event-windows-incomplete';
 const eventTimerMs=windows.reduce((n,[a,b])=>n+(b-a)*1000,0),eventPauseMs=windows.slice(1).reduce((n,[a],i)=>n+(a-windows[i][1])*1000,0);
 const boundaryCompatible=!eventProblem&&Math.abs((windows[0][0]-begin)*1000)<=1000&&Math.abs((windows.at(-1)[1]-begin)*1000-elapsed)<=1000;
 const eventCompatible=boundaryCompatible&&Math.abs(eventTimerMs-timer)<=Math.min(5000,1000*windows.length)&&Math.abs(eventPauseMs-declaredPauseMs)<=Math.min(5000,1000*windows.length);
 const eventEvidence=eventCompatible?'quantization-compatible':eventProblem??'duration-or-boundary-mismatch';
 let gaps=0,gapsWithTimerStop=0,gapsUnexplained=0,previousGps=null,previousTime=null,stillRun=0,stillS=0,uncertainMotionS=0,recordClockBad=false;
 const flush=()=>{if(stillRun>=policy.stationaryMinS)stillS+=stillRun;stillRun=0};
 let prev=null,wi=0;
 for(const p of rows){
  ck(active(),'interrupted');
  if(!integer(p.time)||previousTime!==null&&p.time<=previousTime){recordClockBad=true;flush();prev=null;continue}
  previousTime=p.time;
  if(gps(p)){
   if(previousGps&&p.time-previousGps.time>5){
    gaps++;
    while(wi+1<windows.length&&windows[wi+1][0]<previousGps.time-1)wi++;
    const covered=eventCompatible&&wi+1<windows.length&&windows[wi][1]<=p.time&&windows[wi+1][0]>=previousGps.time&&windows[wi+1][0]>windows[wi][1];
    if(covered)gapsWithTimerStop++;else gapsUnexplained++;
   }
   previousGps=p;
  }
  if(prev){
   const dt=p.time-prev.time;
   if(dt>policy.maxSampleGapS||![p.speed,prev.speed].every(x=>finite(x)&&x>=0&&x<=126)){uncertainMotionS+=dt;flush()}
   else if(Math.max(p.speed,prev.speed)<=policy.stationarySpeedKmh){
    if(gps(p)&&gps(prev)&&distance(p,prev)/dt*3.6<=policy.stationarySpeedKmh)stillRun+=dt;
    else if(finite(p.distance)&&finite(prev.distance)&&p.distance>=prev.distance&&(p.distance-prev.distance)/dt*3.6<=policy.stationarySpeedKmh)stillRun+=dt;
    else{uncertainMotionS+=dt;flush()}
   }else flush();
  }
  prev=p;
 }
 flush();
 let status='unknown',reason='motion-or-clock-unqualified';
 if(declaredPauseMs>0||eventCompatible&&windows.length>1&&eventPauseMs>0||stillS>0){status='pause-evidence';reason=declaredPauseMs>0?'declared-pause':eventPauseMs>0?'event-pause':'stationary-observed'}
 else if(!recordClockBad&&rows.length>=2&&uncertainMotionS===0&&eventCompatible&&windows.length===1){status='no-pause-observed';reason='declared-and-event-and-motion-compatible'}
 else if(!recordClockBad&&rows.length>=2&&uncertainMotionS===0&&events.length===0){status='no-pause-provisional';reason='declared-and-motion-only'}
 ck(active(),'interrupted');
 return {schema:'R17N-pause-evidence-v1',status,reason,eventEvidence,declaredPauseMs,eventPauseMs:eventCompatible?eventPauseMs:null,windows:eventCompatible?windows.length:null,stationaryObservedS:stillS,uncertainMotionS,recordClockBad,gpsLongGaps:gaps,gapsWithTimerStop,gapsUnexplained,physicalAbsenceProven:false,routeQualified:false,activePrescription:false};
}
