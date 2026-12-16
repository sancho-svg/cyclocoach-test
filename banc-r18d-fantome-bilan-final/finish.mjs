// R18D — simulation of ordered-position matching plus traffic-adjusted time.
// The ghost position stays on the historical elapsed clock; corrected difference is a separate metric.
// No real navigation, automatic traffic classification or sound output.
import {createConservativeMatcher} from '../banc-r17c-fantome-ambiguite/match.mjs';
import {createStopJournal} from '../banc-r18b-fantome-journal-arrets/journal.mjs';
import {compareAtProgress} from '../banc-r18a-fantome-chronometrage-routier/clock.mjs';
import {distance} from '../banc-r17a-fantome-chronologie/timeline.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},int=Number.isSafeInteger;
export function createComparison({mode,trace,historicalStops=[],historicalCoverageReviewed=false,cadence}={}){
 ck(mode==='simulation'&&Array.isArray(cadence)&&cadence.length===2&&cadence.every(n=>int(n)&&n>=50&&n<=130)&&cadence[0]<=cadence[1]&&Array.isArray(historicalStops)&&historicalStops.length<=2000,'simulation-required');
 const matcher=createConservativeMatcher({mode,trace}),journal=createStopJournal({mode}),stops=structuredClone(historicalStops);
 const endpoint=structuredClone(trace.points.at(-1)),historicalElapsedMs=trace.elapsedS*1000,totalLengthM=trace.lengthM;
 ck(int(historicalElapsedMs),'historical-clock-unqualified');
 let state='idle',last=null,reason=null,previousFix=null,matched=null,verdict=null;
 const frame=(m=null,c=null)=>({schema:'R18D-comparison-frame-v1',state,reason,cadenceLabel:cadence.join('–')+' tr/min',ghostPosition:state==='tracking'?m?.ghostPosition??null:null,ghostClock:'historical-elapsed',comparisonClock:'traffic-adjusted-at-matched-position',rawDeltaMs:c?.rawDeltaMs??null,adjustedDeltaMs:c?.adjustedDeltaMs??null,delta:c?.direction&&c.minimumDifferenceMs>=1000?{direction:c.direction,seconds:Math.floor(c.minimumDifferenceMs/1000)}:null,verdict,realAudioEnabled:false,activePrescription:false,simulation:true});
 function halt(why){if(state==='finished')return last;state='suspended';reason=why;matcher.interrupt();journal.interrupt();last=frame();return last}
 function start(fix,sample,{explicit=false}={}){
  ck(state==='idle','already-started');
  if(!explicit||fix?.elapsedS!==0||sample?.t!==0)return halt('start-unqualified');
  const m=matcher.start(fix,{explicit:true}),j=journal.observe(sample);
  if(m.status!=='start-qualified'||j.state!=='tracking')return halt('start-unqualified');
  state='tracking';previousFix={...fix};matched=m;last=frame(m);return last;
 }
 function observe(fix,sample,context={}){
  if(state!=='tracking')return last??frame();
  if(!int(sample?.t)||!Number.isFinite(fix?.elapsedS)||Math.abs(sample.t-fix.elapsedS*1000)>0.0001)return halt('clock-divergent');
  const m=matcher.observe(fix),j=journal.observe(sample);
  if(!['matched-fixture','difference-uncertain','time-uncertain'].includes(m.status)||j.state!=='tracking')return halt('position-or-clock-unqualified');
  previousFix={...fix};matched=m;
  // Continue tracking while stationary; never announce a corrected delta there.
  if(j.openStop||context.safeContext!==true||context.routeCertain!==true||context.moving!==true||!Array.isArray(m.deltaRangeS)){
   last=frame(m);return last;
  }
  const elapsedMs=[Math.floor((m.deltaRangeS[0]+fix.elapsedS)*1000),Math.ceil((m.deltaRangeS[1]+fix.elapsedS)*1000)];
  const historical={source:'simulation-fixture',elapsedMs,stops,coverageReviewed:historicalCoverageReviewed===true};
  const c=journal.compare(historical,{sameOrderedPositionReviewed:true,routeCertain:true,safeContext:true,moving:true});
  last=frame(m,c);return last;
 }
 function finish(fix,sample,context={}){
  if(state==='finished')return last;
  if(state!=='tracking')return last??frame();
  const prior=previousFix?{...previousFix}:null;
  observe(fix,sample,context);
  if(state!=='tracking')return last;
  // The actual arrival must be a new, ordered, reviewed crossing, not an arbitrary stop.
  const inside=distance(fix,endpoint)+fix.accuracy<=3;
  const priorOutside=prior&&distance(prior,endpoint)-prior.accuracy>3;
  if(!inside||!priorOutside||!matched||matched.alongM<totalLengthM-3||context.finishBoundaryVerified!==true||context.routeCompleteReviewed!==true)return halt('finish-boundary-unqualified');
  const live=journal.status().clock;
  // The crossing time lies between the previous and current observations. Retain the interval.
  const lower=Math.floor(prior.elapsedS*1000),upper=sample.t;
  ck(int(lower)&&int(upper)&&lower<upper,'finish-clock-unqualified');
  const comparable=context.source==='simulation-fixture'&&context.weatherComparable===true&&context.effortComparable===true&&context.guidanceRespected===true&&context.routeCertain===true&&context.safeContext===true&&context.moving===true&&context.sameOrderedPositionReviewed===true;
  const comparison=compareAtProgress({mode,scope:'observed-section-only',historical:{source:'simulation-fixture',elapsedMs:[historicalElapsedMs,historicalElapsedMs],stops,coverageReviewed:historicalCoverageReviewed===true},live:{...live,elapsedMs:[lower,upper]},context:{sameOrderedPositionReviewed:comparable,routeCertain:comparable,safeContext:comparable,moving:comparable}});
  const qualified=comparable&&['fixture-comparison','difference-uncertain'].includes(comparison.status);
  const win=qualified&&comparison.direction==='ahead'&&comparison.minimumDifferenceMs>=1000;
  verdict={status:qualified?(win?'fixture-ghost-beaten':comparison.direction==='behind'?'fixture-behind':'difference-not-established'):'not-comparable',rawDeltaMs:comparison.rawDeltaMs,adjustedDeltaMs:qualified?comparison.adjustedDeltaMs:null,announcementCandidate:win?'Ton fantôme est battu.':null,physiologicalProgressProven:false,referenceScope:'observed-section-only',realAudioEnabled:false};
  state='finished';reason=qualified?null:'finish-comparability-unqualified';last=frame(null,qualified?comparison:null);return last;
 }
 return Object.freeze({start,observe,finish,reviewEpisode:(i,e)=>{ck(state==='tracking','review-unavailable');const r=journal.reviewEpisode(i,e);last=frame();return {closedStops:r.clock.stops.length,reviewedStops:r.clock.stops.filter(x=>x.causeVerified).length}},interrupt:()=>halt('interrupted'),status:()=>last??frame()});
}
export function publicSummary(v){return {schema:v.schema,state:v.state,reason:v.reason,comparisonAvailable:!!v.delta,cadenceVisible:!!v.cadenceLabel,activePrescription:false,simulation:true,privateValuesExported:false}}
