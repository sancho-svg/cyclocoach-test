// R13Q: integrated shadow rehearsal, deliberately not a live navigation controller.
import {prepareTrace} from '../banc-r12n-recovery/matching.mjs';
import {createDirectionMatcher} from '../banc-r12n-recovery/direction.mjs';
import {prepareAscentPlan,DISTANCE_BASIS} from '../banc-r13p-profil-ascension/profile.mjs';
import {createAscentDisplay} from '../banc-r13n-ascension/ascent.mjs';
import {ascentScene} from '../banc-r13o-ecran-ascension/view.mjs';
const finite=Number.isFinite;
export function createAscentRehearsal(item,{routeKey,prescriptionId,mode}={}){
 if(mode!=='simulation')throw Error('simulation-required');
 const plan=prepareAscentPlan(item,{routeKey,prescriptionId}),model=prepareTrace(item),matcher=createDirectionMatcher(model),display=createAscentDisplay(plan);
 let lastWall=null,paused=false,closed=false;
 const counts={observations:0,forward:0,backward:0,uncertain:0,ascent:0,map:0,candidates:0,stalePrescription:0};
 function targetFor(t,now){
  const valid=t&&t.routeKey===routeKey&&t.prescriptionId===prescriptionId&&t.current===true&&finite(t.at)&&now>=t.at&&now-t.at<4000;
  if(!valid){counts.stalePrescription++;return null}
  return {routeKey,prescriptionId,current:true,range:t.range};
 }
 function step(f,now,target){
  if(closed||paused||!Number.isSafeInteger(now)||lastWall!==null&&now<=lastWall)throw Error('rehearsal-not-ready');
  lastWall=now;counts.observations++;
  const r=matcher.observe(f,now),forward=r.kind==='matched-shadow'&&r.direction==='forward'&&finite(r.approximateAlongM);
  counts[forward?'forward':r.direction==='backward'?'backward':'uncertain']++;
  const state=display.update({now,target:targetFor(target,now),progress:forward?{routeKey,distanceBasis:DISTANCE_BASIS,reliable:true,direction:'forward',alongM:r.approximateAlongM,at:f.t}:null});
  counts[state.mode==='ascent'?'ascent':'map']++;if(state.announcementCandidate)counts.candidates++;
  return {scene:ascentScene(state),mode:state.mode,match:r.kind,direction:r.direction,announcementCandidate:!!state.announcementCandidate,simulation:true,voiceSent:false,routeGuidanceActive:false};
 }
 function suspend(){if(closed)return;paused=true;matcher.gap()}
 function resume(){if(closed||!paused)return false;paused=false;matcher.gap();return true}
 function stop(){closed=true;paused=true;matcher.gap()}
 function summary(){return {...counts,closed,profile:plan.summary,matching:matcher.summary(),simulation:true,gpsTerrainValidated:false,voiceSent:false,coordinatesExported:false,privateProgressExported:false,routeGuidanceActive:false}}
 return {step,suspend,resume,stop,summary};
}
