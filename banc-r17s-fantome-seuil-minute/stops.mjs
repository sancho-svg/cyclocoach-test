// R17S — per-stop classification, never infer an individual stop from accumulated time.
// Duration bounds describe actual measurement uncertainty; cause must have independent provenance.
const ck=(x,m)=>{if(!x)throw Error(m)};
export const policy=Object.freeze({thresholdMs:60000});
export function classifyStop({lowerMs,upperMs,cause='unknown',causeVerified=false,source}={}){
 ck(Number.isSafeInteger(lowerMs)&&Number.isSafeInteger(upperMs)&&lowerMs>=0&&upperMs>=lowerMs&&upperMs<=86400000&&['traffic','voluntary-rest','unknown'].includes(cause)&&typeof causeVerified==='boolean'&&['qualified-observation','simulation-fixture'].includes(source),'invalid-stop-evidence');
 const traffic=cause==='traffic'&&causeVerified;
 let category=traffic?'traffic-stop':upperMs<=policy.thresholdMs?'ordinary-stop':lowerMs>policy.thresholdMs?'presumed-pause':'threshold-uncertain';
 return Object.freeze({schema:'R17S-stop-v1',category,lowerMs,upperMs,cause:traffic?'traffic':causeVerified&&cause==='voluntary-rest'?'voluntary-rest':'unknown',causeVerified:causeVerified&&cause!=='unknown',source,eligibleForReview:category==='presumed-pause',automaticStopAuthorized:false,activePrescription:false});
}
export function reviewStops({mode,episodes,coverageComplete=false,totalDeclaredPauseMs=null}={}){
 ck(mode==='simulation'&&Array.isArray(episodes)&&episodes.length<=10000&&typeof coverageComplete==='boolean'&&(totalDeclaredPauseMs===null||Number.isSafeInteger(totalDeclaredPauseMs)&&totalDeclaredPauseMs>=0&&totalDeclaredPauseMs<=86400000),'invalid-inventory');
 const counts={'ordinary-stop':0,'traffic-stop':0,'presumed-pause':0,'threshold-uncertain':0};
 let previousEnd=-1,sumLower=0,sumUpper=0;
 for(const e of episodes){
  ck(e.source==='simulation-fixture'&&Number.isSafeInteger(e.startMs)&&Number.isSafeInteger(e.endMs)&&e.startMs>=0&&e.endMs>e.startMs&&e.startMs>=previousEnd&&e.lowerMs<=e.endMs-e.startMs&&e.upperMs>=e.endMs-e.startMs,'overlap-or-unqualified-interval');
  previousEnd=e.endMs;
  const r=classifyStop(e);counts[r.category]++;sumLower+=r.lowerMs;sumUpper+=r.upperMs;
 }
 const reconciled=coverageComplete&&totalDeclaredPauseMs!==null&&totalDeclaredPauseMs>=sumLower&&totalDeclaredPauseMs<=sumUpper;
 return {schema:'R17S-reference-review-v1',counts,preference:!reconciled||counts['threshold-uncertain']?'unknown':counts['presumed-pause']?'long-pause-review':'prefer-no-long-pause',coverageComplete,reconciled,routeQualified:false,activePrescription:false,simulation:true};
}
// Convert an already reconciled and independently reviewed long stop into a fixture pause plan.
// A duration threshold alone is never permission to stop on the road.
export function previewPausePlan({mode,episode,site,durationQualified=false}={}){
 ck(mode==='simulation'&&episode?.source==='simulation-fixture','simulation-required');
 const e=classifyStop(episode);
 if(!e.eligibleForReview||!durationQualified||episode.lowerMs!==episode.upperMs||site?.source!=='simulation-fixture'||site.safeZoneReviewed!==true||site.stopLocationVerified!==true||site.trafficExcluded!==true||typeof site.id!=='string'||!site.id||!Number.isFinite(site.alongM)||site.alongM<20||site.alongM>400000||e.lowerMs>1800000)return {status:'not-qualified',plan:null,activePrescription:false};
 return {status:'fixture-plan',plan:{source:'simulation-fixture',historicalPauseVerified:true,historicalStopCause:e.cause==='voluntary-rest'?'voluntary-rest':'presumed-long-pause',historicalCauseVerified:e.cause==='voluntary-rest',historicalThresholdVerified:true,trafficExcluded:true,safeZoneReviewed:true,id:site.id,alongM:site.alongM,durationMs:e.lowerMs},activePrescription:false};
}
