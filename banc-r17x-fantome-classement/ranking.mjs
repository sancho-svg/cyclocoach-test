// R17X — rank verified observed-section candidates; never authorize real riding.
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {reviewObservedRoute} from '../banc-r17v-fantome-bornes-observees/review.mjs';
const DAY=86400000,EPOCH=631065600000,ck=(v,m)=>{if(!v)throw Error(m)},hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),range=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const bounds=(v,a,b)=>Array.isArray(v)&&v.length===2&&range(v[0],a,b)&&range(v[1],v[0],b);
const midpoint=v=>(v[0]+v[1])/2;
const dev=(x,v)=>Math.abs(x-midpoint(v))/Math.max(1,v[1]-v[0]);
export async function rankObservedReferences({mode,originals,limits,now,context,used=[],active=()=>true}={}){
 ck(mode==='simulation'&&Array.isArray(originals)&&originals.length<=1000&&Number.isSafeInteger(now)&&active(),'fixture-required');
 ck(bounds(limits?.durationMinutes,1,1440)&&bounds(limits?.distanceKm,1,300)&&bounds(limits?.ascentM,0,20000)&&bounds(limits?.ageDays,0,3650),'invalid-envelope');
 ck(Array.isArray(used)&&used.every(hex)&&new Set(used).size===used.length,'invalid-history');
 const refuse=reason=>({schema:'R17X-ranking-v1',status:'deferred',reason,candidates:[],activePrescription:false,simulation:true,fullSessionReplayProven:false});
 if(context?.source!=='simulation-fixture'||context.recoveryReviewed!==true||context.recoverySuitable!==true||context.reviewedAt!==now)return refuse('recovery-not-qualified');
 const candidates=[],rejected={},seen=new Set();const reject=k=>{rejected[k]=(rejected[k]??0)+1};
 for(const item of originals){
  ck(active()&&hex(item.id)&&!seen.has(item.id)&&item.raw instanceof ArrayBuffer&&item.raw.byteLength>=14&&item.raw.byteLength<=16*1024*1024,'invalid-original');
  seen.add(item.id);const raw=item.raw.slice(0);checkEnvelope(raw);ck(await hash(raw)===item.id&&active(),'original-integrity-failure');
  if(used.includes(item.id)){reject('already-used');continue}
  const messages=readFIT(raw),review=reviewObservedRoute(messages,{active});
  if(review.status!=='observed-section-candidate'){reject(review.reason);continue}
  const session=messages.find(x=>x.global===18).fields,finish=EPOCH+session[2]*1000+session[7],ageDays=(now-finish)/DAY;
  const durationMinutes=review.trace.elapsedS/60,distanceKm=review.trace.lengthM/1000,ascentM=session[22];
  if(!range(ageDays,...limits.ageDays)||!range(durationMinutes,...limits.durationMinutes)||!range(distanceKm,...limits.distanceKm)||!Number.isSafeInteger(ascentM)||!range(ascentM,0,65534)||!range(ascentM,...limits.ascentM)){reject('outside-envelope');continue}
  // Session ascent is a conservative planning proxy, not a measured ascent of the observed portion.
  const difficultyDeviation=dev(durationMinutes,limits.durationMinutes)+dev(distanceKm,limits.distanceKm)+dev(ascentM,limits.ascentM);
  const conditions=item.conditions;
  const conditionsQualified=conditions?.source==='simulation-fixture'&&conditions.activityId===item.id&&conditions.reviewedAt===now&&conditions.routeQualified===true&&conditions.weatherComparable===true&&conditions.observedBoundariesReviewed===true;
  candidates.push({id:item.id,ageDays,durationMinutes,distanceKm,sessionAscentM:ascentM,shortGapCount:review.trace.gaps.length,difficultyDeviation,conditionsQualified});
 }
 ck(active(),'interrupted');
 candidates.sort((a,b)=>Number(b.conditionsQualified)-Number(a.conditionsQualified)||Number(a.shortGapCount>0)-Number(b.shortGapCount>0)||a.difficultyDeviation-b.difficultyDeviation||a.ageDays-b.ageDays||a.id.localeCompare(b.id));
 return {schema:'R17X-ranking-v1',status:candidates[0]?.conditionsQualified?'fixture-review-candidate':candidates.length?'conditions-pending':'no-candidate',candidates,rejected,reviewCandidateId:candidates[0]?.conditionsQualified?candidates[0].id:null,activePrescription:false,simulation:true,fullSessionReplayProven:false,referenceApproved:false};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,reason:r.reason??null,count:r.candidates.length,withoutShortGaps:r.candidates.filter(c=>c.shortGapCount===0).length,conditionsQualified:r.candidates.filter(c=>c.conditionsQualified).length,rejected:r.rejected??{},activePrescription:false,referenceApproved:false,simulation:true,privateValuesExported:false}}
