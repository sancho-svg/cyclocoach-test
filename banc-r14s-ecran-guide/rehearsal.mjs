// R14R — integrated rehearsal, no audio player, GPS hardware or BLE.
// Training is subordinate to independent navigation and rolling time.
import {createGuidedRunner} from '../banc-r14p-execution-guidee/runner.mjs';
import {createVoiceCoordinator} from '../banc-r14q-voix-guidee/coordinator.mjs';
import {guidedCandidate,guidedPolicy} from '../banc-r14r-repetition-guidee/guidance.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const labels={warmup:'Échauffement',work:'Travail',steady:'Effort régulier',progressive:'Effort progressif',recovery:'Récupération',cooldown:'Retour au calme',easy:'Effort facile'};
export function createGuidedRehearsal(input,{maxHeldMs=120000,maxRecoveryExtensionS=120}={}){
 ck(input?.mode==='simulation'&&int(maxHeldMs,5000,600000),'simulation-required');
 const runner=createGuidedRunner(input,{maxRecoveryExtensionS});
 const c=createVoiceCoordinator({mode:'simulation',eligible:()=>false,targetKey:()=>null,correction:()=>null,guidancePolicy:guidedPolicy,importantAlerts:true});
 let s=null,last=-1,observed=-1,heldSince=null,closed=false,stopped=false,notice=null;
 const counts={virtualMessages:0,virtualFinished:0,virtualCancelled:0,staleFrames:0,prolongedInterruptions:0};
 function clock(t){ck(!closed&&s&&int(t,0,Number.MAX_SAFE_INTEGER)&&t>=last,'invalid-clock');last=t;}
 function start(t){ck(!s&&int(t,0,Number.MAX_SAFE_INTEGER),'invalid-start');runner.start(t);last=t;heldSince=t;
  s={mode:'simulation',epoch:c.start(),t:t/1000,suspended:false,localAudioReady:true,voiceMode:'actif',functions:{hydration:true,navigation:true,cadenceCorrection:false,guidedWorkout:true},gpsOK:false,routeCertain:false,routeRevision:input.routeRevision,navigationHold:true,guidedMode:true,guidedActive:false,guidedCandidate:null,importantAlertCodes:[]};
  c.tick(s);return frame();
 }
 function refresh(t){
  clock(t);
  const stale=observed<0||t-observed>=4000;
  if(stale){
   if(s.guidedActive)counts.staleFrames++;
   if(heldSince===null)heldSince=observed+4000;
   s={...s,gpsOK:false,routeCertain:false,navigationHold:true,guidedActive:false,guidedCandidate:null,rollingEvidence:null};
  }
  if(!stopped&&runner.view().state!=='completed'&&heldSince!==null&&t-heldSince>=maxHeldMs){runner.stop();stopped=true;notice='Interruption prolongée : exercice arrêté';counts.prolongedInterruptions++;}
  if(stopped)s={...s,guidedActive:false,guidedCandidate:null,importantAlertCodes:['interruption']};
  s={...s,t:t/1000};c.tick(s);
 }
 function step(t,x={},nav={}){
  clock(t);ck(t>observed,'duplicate-observation');
  // Expire the previous observation before accepting a new sample. A long
  // outage is never treated as a single qualified interval.
  if(observed>=0&&t-observed>=4000){if(heldSince===null)heldSince=observed+4000;if(t-heldSince>=maxHeldMs&&!stopped){runner.stop();stopped=true;notice='Interruption prolongée : exercice arrêté';counts.prolongedInterruptions++}}
  observed=t;
  const qualified=nav.routeRevision===input.routeRevision&&nav.qualified===true&&int(nav.at,0,t)&&t-nav.at<4000;
  if(input.environment==='road')x={...x,roadExerciseClear:x.roadExerciseClear===true&&qualified&&nav.gpsOK===true&&nav.hold===false};
  let v=runner.view();
  if(!stopped&&['active','held','paused'].includes(v.state)){v=runner.step(t,x);if(v.state==='interrupted'){stopped=true;notice=v.reason}}
  if(v.state==='active'||v.state==='completed')heldSince=null;else if(heldSince===null)heldSince=t;
  if(!stopped&&v.state!=='completed'&&heldSince!==null&&t-heldSince>=maxHeldMs){runner.stop();stopped=true;notice='Interruption prolongée : exercice arrêté';counts.prolongedInterruptions++;v=runner.view()}
  const active=!stopped&&v.state==='active';
  const motion=nav.rollingEvidence;
  const rolling=motion&&int(motion.timeMs,0,t)&&t-motion.timeMs<4000&&['moving','still','unknown','paused'].includes(motion.kind)?motion:null;
  s={...s,t:t/1000,gpsOK:nav.gpsOK===true,routeCertain:qualified,navigationHold:nav.hold===true||(input.environment==='road'&&!qualified),rollingEvidence:rolling,guidedActive:active,guidedCandidate:active?guidedCandidate(v,input.sessionId,t):null,importantAlertCodes:stopped?['interruption']:[]};
  c.tick(s);
  // Only ordinary fixed navigation actions from R6B are eligible here.
  // Route analysis is injected for the rehearsal, not independently certified.
  if(qualified&&nav.candidate)c.offer(s,nav.candidate);
  if(s.guidedCandidate)c.offer(s,s.guidedCandidate);
  return frame();
 }
 function frame(){
  const v=runner.view(),active=!stopped&&s?.guidedActive===true&&v.state==='active';
  return {state:stopped?'interrupted':v.state==='active'&&!active?'held':v.state,phase:active?labels[v.phase.role]:null,target:active?{metric:v.phase.metric,range:[...v.phase.range]}:null,remainingS:active?v.phase.remainingS:null,notice:notice??(active?null:v.state==='completed'?'Séance guidée terminée':'Consignes suspendues'),navigationIndependent:true,simulation:true,realAudioEnabled:false};
 }
 function take(t){refresh(t);const m=c.take(s);if(m)counts.virtualMessages++;return m}
 function finish(m,outcome,t){refresh(t);const r=c.finish(m,outcome,s);if(r)counts[r.completed?'virtualFinished':'virtualCancelled']++;return r}
 function pause(t){refresh(t);if(stopped)return frame();runner.pause(t);heldSince=t;s={...s,guidedActive:false,guidedCandidate:null};c.tick(s);return frame()}
 function resume(t){refresh(t);if(stopped)return frame();runner.resume(t);heldSince=t;return frame()}
 function tick(t){refresh(t);return frame()}
 function end(t){refresh(t);runner.stop();c.stop(s);closed=true;return frame()}
 return {start,step,frame,tick,take,finish,pause,resume,end,voiceStatus:()=>c.status,summary:()=>({...counts,runner:runner.summary(),simulation:true,voiceSent:false,coordinatesExported:false,measurementsExported:false})};
}
