// R5: explain the existing strict timer gate without relaxing it.
// Output contains only technical classifications, not timestamps, durations or FIT bytes.
import {inspectLocalFit} from '../banc-r5-fit/fit-preview.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const integer=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const check=(x,m)=>{if(!x)throw Error(m)};
function differenceBand(ms){return ms===0?'exact':Math.abs(ms)<=1000?'up-to-1s':Math.abs(ms)<=2000?'1-to-2s':Math.abs(ms)<=5000?'2-to-5s':'over-5s'}
export function diagnoseTimer(messages){
 const sessions=messages.filter(m=>m.global===18);check(sessions.length===1,'Une session requise');const s=sessions[0].fields;
 const start=s[2],elapsed=s[7],timer=s[8];check(integer(start,0,0x7fffffff)&&integer(elapsed,1000,86400000)&&integer(timer,1,elapsed),'Temps déclarés incompatibles');
 const end=start+elapsed/1000,events=messages.filter(m=>m.global===21&&m.fields[0]===0).map(m=>m.fields);
 const typeCounts={start:0,stop:0,stopAll:0,other:0},unsupportedTypes=new Set();
 for(const f of events){if(f[1]===0)typeCounts.start++;else if(f[1]===1)typeCounts.stop++;else if(f[1]===4)typeCounts.stopAll++;else{typeCounts.other++;unsupportedTypes.add(integer(f[1],0,254)?f[1]:'absent');}}
 let reason=events.length?'exact':'no-timer-events',open=null,last=-1,closed=0,sum=0,previousEnd=-1;
 for(const f of events){const t=f[253],type=f[1];
  if(!Number.isSafeInteger(t)){reason='timestamp-missing-or-invalid';break;}
  if(t<start){reason='event-before-session';break;}
  if(t>end){reason=t<=Math.ceil(end)?'event-in-fractional-end-second':'event-after-session';break;}
  if(t<last){reason='events-out-of-order';break;}last=t;
  if(type===0){if(open!==null||t<previousEnd){reason='start-while-running';break;}open=t;}
  else if(type===1||type===4){if(open===null){reason='stop-without-start';break;}if(t<=open){reason='zero-length-window';break;}sum+=t-open;closed++;previousEnd=t;open=null;}
  else{reason='unsupported-event-type';break;}
 }
 let difference=null,direction=null;
 if(reason==='exact'){
  if(open!==null)reason='unclosed-window';else if(!closed)reason='no-complete-window';else{
   const delta=sum*1000-timer;difference=differenceBand(delta);direction=delta===0?'equal':delta>0?'events-longer':'events-shorter';
   if(delta!==0)reason='duration-mismatch';
  }
 }
 return {reason,strictTimerVerified:reason==='exact',typeCounts,unsupportedTypes:[...unsupportedTypes],elapsedHasFraction:elapsed%1000!==0,timerHasFraction:timer%1000!==0,differenceBand:difference,differenceDirection:direction};
}
export async function inspectTimer(bytes,{active=()=>true}={}){
 check(active(),'Lecture interrompue');const p=await inspectLocalFit(bytes,{active});const raw=bytes.slice();const technical=diagnoseTimer(readFIT(raw.buffer));check(active(),'Lecture interrompue');
 return {ok:true,crcVerified:p.crcVerified,technical,persisted:false,associationAuthorized:false,phaseAttributionAuthorized:false,learningEligible:false};
}
