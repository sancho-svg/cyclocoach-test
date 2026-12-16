// R18B — bounded stop journal from sequential simulated samples.
// Cause is supplied by independently reviewed fixture evidence, NEVER inferred from speed or duration.
import {compareAtProgress} from '../banc-r18a-fantome-chronometrage-routier/clock.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},int=Number.isSafeInteger,MAX=86400000;
export const policy=Object.freeze({maximumSampleGapMs:2000,stationaryMaxKmh:.5,movingMinKmh:2,maximumEpisodes:2000});
export function createStopJournal({mode}={}){
 ck(mode==='simulation','simulation-required');
 let previous=null,open=null,stops=[],state='idle',reason=null;
 const snapshot=()=>({source:'simulation-fixture',elapsedMs:[previous?.t??0,previous?.t??0],stops:structuredClone(stops),coverageReviewed:state==='tracking'&&!open&&previous?.motion==='moving'});
 const output=()=>({schema:'R18B-stop-journal-v1',state,reason,openStop:!!open,clock:snapshot(),activePrescription:false,simulation:true});
 function suspend(why){state='suspended';reason=why;return output()}
 function observe(s){
  if(state==='suspended')return output();
  if(!s||!int(s.t)||s.t<0||s.t>MAX||s.source!=='simulation-fixture'||s.gpsQualified!==true||s.routeCertain!==true||!Number.isFinite(s.speedKmh)||s.speedKmh<0||s.speedKmh>126)return suspend('observation-unqualified');
  const motion=s.stationaryVerified===true&&s.speedKmh<=policy.stationaryMaxKmh?'still':s.movementVerified===true&&s.speedKmh>=policy.movingMinKmh?'moving':'uncertain';
  if(!previous){
   if(s.t!==0||motion!=='moving')return suspend('start-unqualified');
   previous={t:s.t,motion};state='tracking';return output();
  }
  if(s.t<=previous.t||s.t-previous.t>policy.maximumSampleGapMs)return suspend('clock-gap');
  if(motion==='uncertain')return suspend('motion-uncertain');
  if(motion==='still'){
   if(!open){if(stops.length>=policy.maximumEpisodes)return suspend('episode-limit');open={startMs:previous.t,firstStill:s.t,lastStill:s.t}}
   else open.lastStill=s.t;
  }else if(open){
   const lower=open.lastStill-open.firstStill,upper=s.t-open.startMs;
   // A single stationary sample establishes no positive minimum stationary duration.
   stops.push({source:'simulation-fixture',startMs:open.startMs,endMs:s.t,durationMs:[lower,upper],cause:'unknown',causeVerified:false,stationaryVerified:lower>0,closed:true});
   open=null;
  }
  previous={t:s.t,motion};return output();
 }
 function reviewEpisode(index,evidence){
  ck(state==='tracking'&&int(index)&&index>=0&&index<stops.length&&evidence?.source==='simulation-fixture'&&evidence.independentlyReviewed===true&&['traffic','voluntary-rest','ordinary'].includes(evidence.cause),'review-unqualified');
  const e=stops[index];
  ck(!e.causeVerified&&e.startMs===evidence.startMs&&e.endMs===evidence.endMs,'review-divergent');
  stops[index]={...e,cause:evidence.cause,causeVerified:true};return output();
 }
 function compare(historical,context){
  // Never compare across an unresolved open interval or a gap in observations.
  return compareAtProgress({mode,scope:'observed-section-only',historical,live:snapshot(),context:{...context,moving:context?.moving===true&&previous?.motion==='moving'&&state==='tracking'&&!open}});
 }
 return Object.freeze({observe,reviewEpisode,compare,status:output,interrupt:()=>suspend('interrupted')});
}
export function publicSummary(r){return {schema:r.schema,state:r.state,reason:r.reason,openStop:r.openStop,closedStops:r.clock.stops.length,reviewedStops:r.clock.stops.filter(x=>x.causeVerified).length,activePrescription:false,simulation:true,privateValuesExported:false}}
