// R17R — simulated pause guidance. No GPS, audio, road-safety verification or real prescription.
// The caller must establish the historic pause and a safe stop zone independently.
// A failed or delayed pause cannot become a comparable result.
const ck=(x,m)=>{if(!x)throw Error(m)},finite=Number.isFinite,range=(x,a,b)=>finite(x)&&x>=a&&x<=b;
export const policy=Object.freeze({warningDistanceM:200,zoneToleranceM:15,stationaryConfirmationMs:3000,maxObservationGapMs:2000,stationaryMaxKmh:0.5,maxPauseMs:1800000});
export function createGuidedPause({mode,plan}={}){
 ck(mode==='simulation'&&plan?.source==='simulation-fixture'&&plan.historicalPauseVerified===true&&((plan.historicalStopCause==='voluntary-rest'&&plan.historicalCauseVerified===true)||(plan.historicalStopCause==='presumed-long-pause'&&plan.historicalCauseVerified===false&&plan.historicalThresholdVerified===true&&plan.trafficExcluded===true))&&plan.safeZoneReviewed===true&&typeof plan.id==='string'&&plan.id.length>0&&range(plan.alongM,20,400000)&&Number.isSafeInteger(plan.durationMs)&&range(plan.durationMs,60001,policy.maxPauseMs),'qualified-fixture-required');
 const p=Object.freeze({...plan});let state='approach',last=null,stillSince=null,started=null,readyAt=null,reason=null,comparable=false;
 const view=(event=null)=>({schema:'R17R-guided-pause-v1',state,event,reason,remainingMs:state==='holding'?Math.max(0,p.durationMs-(last-started)):null,pauseDurationMs:p.durationMs,comparisonSuspended:state!=='completed'&&state!=='approach',pauseMatched:comparable,simulation:true,realAudioEnabled:false,activePrescription:false});
 const suspend=r=>{state='suspended';reason=r;comparable=false;return view('comparison-suspended')};
 function observe(s){
  if(['completed','suspended'].includes(state))return view();
  ck(s?.mode==='simulation','simulation-required');
  if(!Number.isSafeInteger(s.monoMs)||s.monoMs<0||last!==null&&(s.monoMs<=last||s.monoMs-last>policy.maxObservationGapMs))return suspend('clock-or-observation-gap');
  last=s.monoMs;
  if(s.routeCertain!==true||s.gpsFresh!==true||!range(s.alongM,0,400000)||!range(s.speedKmh,0,126)||typeof s.stationaryConfirmed!=='boolean')return suspend('position-or-motion-unqualified');
  const remaining=p.alongM-s.alongM,inZone=Math.abs(remaining)<=policy.zoneToleranceM;
  const still=s.stationaryConfirmed===true&&s.speedKmh<=policy.stationaryMaxKmh;
  // Traffic stops never satisfy a scheduled rest or trigger a restart instruction.
  if(still&&s.stopCause==='traffic'){
   if(state==='holding'||state==='ready-to-resume')return suspend('traffic-conflicts-with-rest');
   stillSince=null;if(state==='confirming-stop')state='warning';return view('traffic-stop-neutral');
  }
  if(state==='approach'){
   if(remaining>policy.warningDistanceM)return view();
   if(remaining < -policy.zoneToleranceM)return suspend('pause-point-passed');
   state='warning';return view('prepare-safe-stop');
  }
  if(state==='warning'||state==='confirming-stop'){
   if(remaining < -policy.zoneToleranceM)return suspend('pause-point-passed');
   if(!inZone){stillSince=null;state='warning';return view()}
   // No order to stop in traffic; the designated zone must remain actually usable.
   if(s.safeToStop!==true)return suspend('stop-unsafe-or-unverified');
   if(!still){stillSince=null;state='warning';return view()}
   if(s.stopCause!=='voluntary-rest')return suspend('stop-cause-unverified');
   if(s.safeToRemain!==true)return suspend('remaining-unsafe-or-unverified');
   if(stillSince===null){stillSince=last;state='confirming-stop';return view()}
   if(last-stillSince<policy.stationaryConfirmationMs)return view();
   if(last-stillSince>=p.durationMs)return suspend('pause-too-short-for-confirmation');
   // Count from confirmed stationarity, not from a voice prompt.
   started=stillSince;state='holding';return view('pause-started');
  }
  if(state==='holding'){
   if(!inZone||!still)return suspend('pause-interrupted');
   if(s.stopCause!=='voluntary-rest')return suspend('stop-cause-unverified');
   if(s.safeToRemain!==true)return suspend('remaining-unsafe-or-unverified');
   if(last-started>=p.durationMs){state='ready-to-resume';readyAt=last;return view('pause-finished-resume-when-safe')}
   return view();
  }
  if(state==='ready-to-resume'){
   if(still){if(last-readyAt>policy.maxObservationGapMs)return suspend('additional-stop-time');return view()}
   if(s.safeToResume!==true||!inZone)return suspend('restart-not-qualified');
   // A conservative bound: actual additional stopping time is not erased.
   if(last-readyAt>policy.maxObservationGapMs)return suspend('additional-stop-time');
   state='completed';comparable=true;return view('pause-matched-with-sampling-uncertainty');
  }
  return suspend('unexpected-state');
 }
 return Object.freeze({observe,interrupt:()=>suspend('explicit-interruption'),status:()=>view()});
}
export function publicSummary(v){return {schema:v.schema,state:v.state,reason:v.reason,pauseMatched:v.pauseMatched,simulation:true,realAudioEnabled:false,activePrescription:false,privateValuesExported:false}}
