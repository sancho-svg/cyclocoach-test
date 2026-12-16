// R18R — simulated D44 pause guidance. No actual stop or navigation authorization.
import {previewPausePlan} from '../banc-r17s-fantome-seuil-minute/stops.mjs';
const ck=(b,m)=>{if(!b)throw Error(m)},finite=Number.isFinite;
export const policy=Object.freeze({approachM:80,siteToleranceM:12,maxAccuracyM:10,stationaryMaxMps:.5,stationaryConfirmMs:3000,maxObservationGapMs:2000,departureMinMps:1.2});
const out=(state,extra={})=>({state,remainingMs:null,announcement:null,comparisonSuspended:true,automaticStopAuthorized:false,activePrescription:false,simulationOnly:true,...extra});
const valid=g=>finite(g?.monoMs)&&g.monoMs>=0&&finite(g.alongM)&&g.alongM>=0&&finite(g.speedMps)&&g.speedMps>=0&&g.speedMps<=35&&finite(g.accuracyM)&&g.accuracyM>0&&g.accuracyM<=policy.maxAccuracyM&&g.fresh===true&&g.ordered===true;
export function createPauseSimulation({episode,site,durationQualified=false}={}){
 const review=previewPausePlan({mode:'simulation',episode,site,durationQualified});
 if(review.status!=='fixture-plan')return {status:'not-qualified',plan:null};
 const plan=Object.freeze({...review.plan});let state='approaching',previous=null,stationarySince=null,pauseSince=null,announced=false,remaining=plan.durationMs;
 const response=extra=>out(state,extra);
 function abort(reason){state='comparison-suspended';stationarySince=null;pauseSince=null;return response({reason,announcement:null})}
 function update(g){
  if(['comparison-suspended','completed'].includes(state))return response({reason:'terminal'});
  if(!finite(g?.monoMs)||g.monoMs<0||(previous!==null&&g.monoMs<=previous))return abort('non-monotonic-clock');
  const elapsed=previous===null?0:g.monoMs-previous;previous=g.monoMs;
  // Traffic/safety always override every state, including countdown or release.
  if(g.traffic===true||g.unsafe===true||g.detour===true)return abort('safety-or-traffic');
  if(!valid(g))return abort('unqualified-observation');
  if(elapsed>policy.maxObservationGapMs&&(state==='confirming-stop'||state==='countdown'||state==='wait-safe-resume'))return abort('observation-gap');
  const d=plan.alongM-g.alongM,atSite=Math.abs(d)<=policy.siteToleranceM;
  if(state==='approaching'){
   if(d < -policy.siteToleranceM)return abort('site-passed');
   if(d>policy.approachM)return response({reason:'not-yet-near'});
   // Simulated safe site evidence must be present at the time of announcement.
   if(g.siteSafeNow!==true)return abort('safe-site-unconfirmed');
   state='await-stop';announced=true;
   return response({announcement:'approach-pause',reason:'qualified-site-ahead'});
  }
  if(state==='await-stop'||state==='confirming-stop'){
   if(d < -policy.siteToleranceM)return abort('site-passed');
   if(g.siteSafeNow!==true)return abort('safe-site-unconfirmed');
   if(!atSite||g.speedMps>policy.stationaryMaxMps){
    state='await-stop';stationarySince=null;return response({reason:'waiting-confirmed-immobility'});
   }
   if(stationarySince===null){stationarySince=g.monoMs;state='confirming-stop';return response({reason:'confirming-immobility'})}
   if(g.monoMs-stationarySince<policy.stationaryConfirmMs)return response({reason:'confirming-immobility'});
   state='countdown';pauseSince=g.monoMs;return response({remainingMs:remaining,announcement:'pause-countdown-start'});
  }
  if(state==='countdown'){
   if(!atSite||g.speedMps>policy.stationaryMaxMps)return abort('premature-departure');
   if(g.siteSafeNow!==true)return abort('safe-site-unconfirmed');
   remaining=Math.max(0,plan.durationMs-(g.monoMs-pauseSince));
   if(remaining>0)return response({remainingMs:remaining});
   state='wait-safe-resume';
   return response({remainingMs:0,announcement:'pause-complete-when-safe',reason:'do-not-force-resume'});
  }
  if(state==='wait-safe-resume'){
   // No automatic resume. The driver/rider decides and safe movement must be observed.
   if(g.siteSafeNow!==true)return abort('safe-site-unconfirmed');
   if(g.speedMps<=policy.stationaryMaxMps&&atSite)return response({remainingMs:0,reason:'await-safe-voluntary-resume'});
   if(g.resumeSafe!==true||g.speedMps<policy.departureMinMps||d>policy.siteToleranceM)return abort('resume-unqualified');
   state='completed';return response({remainingMs:0,reason:'simulated-resumption-observed',comparisonRevalidationRequired:true});
  }
  return abort('unknown-state');
 }
 return {status:'fixture-simulation-ready',plan,update,interrupt:()=>abort('interrupted'),state:()=>state,approachAnnounced:()=>announced};
}
