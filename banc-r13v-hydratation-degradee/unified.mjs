// R13V — independent hydration when motion is confirmed.
import {prepareTrace} from '../banc-r12n-recovery/matching.mjs';
import {createDirectionMatcher} from '../banc-r12n-recovery/direction.mjs';
import {prepareAscentPlan,DISTANCE_BASIS} from '../banc-r13p-profil-ascension/profile.mjs';
import {createAscentDisplay} from '../banc-r13n-ascension/ascent.mjs';
import {ascentScene} from '../banc-r13o-ecran-ascension/view.mjs';
import {candidateFor,ascentPolicy,ASCENT_TEXT} from '../banc-r13r-voix-ascension/voice-bridge.mjs';
import {prepareRoadShadow} from '../banc-r13u-integration-route/road-shadow.mjs';
import {createRollingEvidence} from './rolling-evidence.mjs';
import {createVoiceCoordinator} from '../banc-r6b-voix/coordinator.mjs';
const finite=Number.isFinite,token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
export function createDegradedRehearsal(item,{mode,routeKey,prescriptionId,scope,elements}={}){
 if(mode!=='simulation'||!token(routeKey)||!token(prescriptionId))throw Error('simulation-reference-required');
 const plan=prepareAscentPlan(item,{routeKey,prescriptionId}),matcher=createDirectionMatcher(prepareTrace(item)),display=createAscentDisplay(plan);
 const roadModel=prepareRoadShadow(item,{mode,routeRevision:routeKey,scope,elements});
 const roadPolicy=(m,s,playing)=>{const n=s.navigationCandidate;return !!(n&&n.origin==='C45-local-road-nodes-simulation'&&m.eventId===n.eventId&&m.routeRevision===n.routeRevision&&m.text===n.text&&finite(m.distanceM)&&Math.abs(m.distanceM-n.distanceM)<=25&&s.t>=m.t&&(playing||s.t-m.t<=3))};
 const isAscent=m=>m?.text===ASCENT_TEXT&&m?.eventId?.startsWith('ascent-');
 const coordinator=createVoiceCoordinator({mode:'simulation',eligible:()=>false,targetKey:a=>a?.join(':'),correction:()=>null,navigationPolicy:(m,s,playing)=>{
  if(isAscent(m))return ascentPolicy(m,s,playing);
  return !!s.roadCandidate&&roadPolicy(m,{...s,navigationCandidate:s.roadCandidate},playing)===true;
 }});
 let s={mode:'simulation',epoch:coordinator.start(),t:0,suspended:false,localAudioReady:true,voiceMode:'actif',functions:{hydration:true,navigation:true,cadenceCorrection:false},gpsOK:false,routeCertain:false,routeRevision:routeKey,turnPending:true,navigationHold:true,roadCandidate:null,ascentApproach:null};
 let last=null,closed=false,paused=false,holdUntil=0;const motion=createRollingEvidence();
 const stats={observations:0,ascentFrames:0,ascentCandidates:0,ascentOffered:0,roadOffered:0,roadUnknown:0,virtualFinished:0,virtualCancelled:0};
 function set(p){s={...s,...p};coordinator.tick(s)}
 function update(f,now,target,{voiceMode='actif'}={}){
  if(closed||paused||!Number.isSafeInteger(now)||now<0||last!==null&&now<=last)throw Error('invalid-step');
  last=now;stats.observations++;
  const rollingEvidence=motion.update(f,now),moving=rollingEvidence.kind==='moving';
  const r=matcher.observe(f,now),forward=r.kind==='matched-shadow'&&r.direction==='forward'&&finite(r.approximateAlongM)&&now-f.t>=0&&now-f.t<4000;
  const targetOK=target?.routeKey===routeKey&&target?.prescriptionId===prescriptionId&&target?.current===true&&finite(target.at)&&now>=target.at&&now-target.at<4000;
  const state=display.update({now,target:targetOK?target:null,progress:forward?{routeKey,distanceBasis:DISTANCE_BASIS,reliable:true,direction:'forward',alongM:r.approximateAlongM,at:f.t}:null});
  if(state.mode==='ascent')stats.ascentFrames++;
  const road=roadModel.assess(forward?{simulation:true,routeRevision:routeKey,distanceBasis:DISTANCE_BASIS,reliable:true,direction:'forward',alongM:r.approximateAlongM,at:f.t,uncertaintyM:f.accuracy+r.approximateCrossTrackM+1}:null,now);
  const assessment=road?.routeRevision===routeKey&&road?.distanceBasis===DISTANCE_BASIS&&road?.qualified===true&&finite(road.at)&&now>=road.at&&now-road.at<4000&&['clear','hold'].includes(road.state);
  if(!assessment)stats.roadUnknown++;
  const turn=assessment&&road.state==='hold',candidate=turn?road.candidate:null;
  if(turn)holdUntil=now+10000;else if(assessment&&road.state==='clear')holdUntil=0;
  const hold=turn||now<holdUntil;
  const roadCandidate=forward&&candidate?.type==='navigation'&&candidate.origin==='C45-local-road-nodes-simulation'&&candidate.routeRevision===routeKey&&typeof candidate.eventId==='string'&&!candidate.eventId.startsWith('ascent-')&&candidate.text!==ASCENT_TEXT&&finite(candidate.distanceM)&&candidate.distanceM>=0&&candidate.distanceM<=150?Object.freeze({...candidate}):null;
  const next=forward?plan.climbs.find(c=>c.startM>r.approximateAlongM):null;
  const approach=next?{climbId:next.id,routeRevision:routeKey,forward:true,reliable:true,distanceM:next.startM-r.approximateAlongM,t:f.t/1000}:null;
  set({t:now/1000,voiceMode,gpsOK:forward||moving,routeCertain:forward,turnPending:!assessment||turn,navigationHold:hold,roadCandidate,ascentApproach:approach,rollingEvidence,navigationCandidate:roadCandidate});
  if(roadCandidate&&coordinator.offer(s,roadCandidate))stats.roadOffered++;
  if(state.announcementCandidate){stats.ascentCandidates++;const c=candidateFor(s,state.announcementCandidate);if(c){s={...s,navigationCandidate:c};if(coordinator.offer(s,c))stats.ascentOffered++}}
  return {scene:ascentScene(state),mode:state.mode,match:r.kind,direction:r.direction,roadAssessment:assessment?road.state:'unknown',audioPlayed:false};
 }
 function take(){if(closed||paused)return null;return coordinator.take(s)}
 function finish(m,outcome){const a=coordinator.finish(m,outcome,s);if(a){stats[a.completed?'virtualFinished':'virtualCancelled']++}return a}
 function suspend(){if(closed)return;paused=true;matcher.gap();motion.gap();set({suspended:true,gpsOK:false,routeCertain:false,turnPending:true,navigationHold:true,roadCandidate:null,ascentApproach:null,navigationCandidate:null})}
 function resume(){if(closed||!paused)return false;paused=false;matcher.gap();motion.gap();set({suspended:false});return true}
 function stop(){if(closed)return;closed=true;paused=true;matcher.gap();motion.gap();coordinator.stop(s)}
 return {update,take,finish,suspend,resume,stop,voiceStatus:()=>coordinator.status,summary:()=>({...stats,motion:motion.summary(),rolling:coordinator.status.rolling,road:roadModel.summary(),simulation:true,voiceSent:false,realAudioEnabled:false,coordinatesExported:false,privateProgressExported:false,routeGuidanceActive:false,gpsTerrainValidated:false})};
}
