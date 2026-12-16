// R18F — conservative FIT-to-common-segment prototype, synthetic inputs only.
// Reject gaps, unmatched endpoints and uncertain route order. No real route approval.
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {reviewObservedRoute} from '../banc-r17v-fantome-bornes-observees/review.mjs';
import {createConservativeMatcher} from '../banc-r17c-fantome-ambiguite/match.mjs';
import {distance} from '../banc-r17a-fantome-chronologie/timeline.mjs';
import {compareSport} from '../banc-r18e-fantome-bilan-sportif/bilan.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},finite=Number.isFinite,valid=(x,a,b)=>finite(x)&&x>=a&&x<=b,hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export const policy=Object.freeze({checkpointM:300,endpointM:1,fixtureAccuracyM:.5,altitudeAgreementM:5});
async function inspect(input,active){
 ck(hex(input?.id)&&input.raw instanceof ArrayBuffer&&input.raw.byteLength>=14&&input.raw.byteLength<=16*1024*1024&&active(),'original-required');
 const raw=input.raw.slice(0);checkEnvelope(raw);ck(await hash(raw)===input.id&&active(),'original-integrity-failure');
 const m=readFIT(raw),review=reviewObservedRoute(m,{active});
 if(review.status!=='observed-section-candidate'||review.trace.gaps.length)return null;
 const rows=records(m),p=review.trace.points;
 const first=rows.findIndex(r=>r.lat===p[0].lat&&r.lon===p[0].lon&&finite(r.time));
 if(first<0)return null;
 const r=rows.slice(first,first+p.length);
 if(r.length!==p.length||!r.every((x,i)=>x.lat===p[i].lat&&x.lon===p[i].lon&&x.time-r[0].time===p[i].elapsedS))return null;
 return {rows:r,trace:review.trace};
}
function summarize(rows,i,j,target){
 let hr=0,heartSeconds=0,cad=0,cadenceSeconds=0,pedalingSeconds=0,inTargetSeconds=0;
 for(let k=i+1;k<=j;k++){
  const a=rows[k-1],b=rows[k];
  // This prototype uses only continuous moving portions with one-second observations.
  if(b.time-a.time!==1||!valid(a.speed,2,126)||!valid(b.speed,2,126)||!valid(b.distance-a.distance,.01,35)||distance(a,b)<.5)return null;
  if(valid(a.hr,35,220)&&valid(b.hr,35,220)){hr+=(a.hr+b.hr)/2;heartSeconds++}
  if(!valid(a.cadence,0,200)||!valid(b.cadence,0,200)){pedalingSeconds++;continue}
  if(a.cadence===0&&b.cadence===0)continue;
  pedalingSeconds++;
  if(a.cadence>0&&b.cadence>0){cad+=(a.cadence+b.cadence)/2;cadenceSeconds++;if(target&&a.cadence>=target[0]&&a.cadence<=target[1]&&b.cadence>=target[0]&&b.cadence<=target[1])inTargetSeconds++}
 }
 return {source:'simulation-fixture',movingS:j-i,heartSeconds,heartMean:heartSeconds?hr/heartSeconds:null,pedalingSeconds,cadenceSeconds,cadenceMean:cadenceSeconds?cad/cadenceSeconds:null,inTargetSeconds};
}
export async function comparePairedFits({mode,historical,live,context,target=null,active=()=>true}={}){
 ck(mode==='simulation'&&active()&&historical?.id!==live?.id,'simulation-required');
 const fail=reason=>({schema:'R18F-paired-fit-v1',status:'deferred',reason,pairedSegments:0,bilan:null,simulation:true,activePrescription:false,referenceApproved:false});
 if(context?.source!=='simulation-fixture'||context.sameOrderedRouteReviewed!==true||context.weatherComparable!==true||context.effortComparable!==true||context.stopsReviewed!==true)return fail('comparability-unqualified');
 if(target!==null)ck(Array.isArray(target)&&target.length===2&&valid(target[0],1,200)&&valid(target[1],target[0],200),'invalid-target');
 const h=await inspect(historical,active),l=await inspect(live,active);ck(active(),'interrupted');
 if(!h||!l)return fail('observed-trace-unqualified');
 const hp=h.trace.points,lp=l.trace.points;
 if(distance(hp[0],lp[0])>policy.endpointM||distance(hp.at(-1),lp.at(-1))>policy.endpointM)return fail('endpoints-divergent');
 const trace={schema:'R17A-ordered-trace-v1',points:hp,gaps:[],lengthM:h.trace.lengthM,elapsedS:h.trace.elapsedS};
 const matcher=createConservativeMatcher({mode,trace});
 const fix=p=>({...p,accuracy:policy.fixtureAccuracyM});
 if(matcher.start(fix(lp[0]),{explicit:true}).status!=='start-qualified')return fail('start-unqualified');
 const checkpoints=[0];for(let i=1;i<hp.length-1;i++)if(hp[i].alongM-hp[checkpoints.at(-1)].alongM>=policy.checkpointM&&hp.at(-1).alongM-hp[i].alongM>=50)checkpoints.push(i);
 checkpoints.push(hp.length-1);
 const matched=[0];let next=1;
 for(let i=1;i<lp.length;i++){
  if(i%1024===0)ck(active(),'interrupted');
  const p=lp[i],r=matcher.observe(fix(p));
  if(!['matched-fixture','difference-uncertain','time-uncertain'].includes(r.status))return fail('ordered-route-unqualified');
  if(next<checkpoints.length){
   const q=hp[checkpoints[next]];
   if(distance(p,q)<=policy.endpointM&&Math.abs(r.alongM-q.alongM)<=policy.endpointM){matched.push(i);next++}
   else if(r.alongM>q.alongM+policy.endpointM)return fail('checkpoint-not-observed');
  }
 }
 if(matched.length!==checkpoints.length||matched.at(-1)!==lp.length-1)return fail('checkpoint-not-observed');
 const segments=[];
 for(let i=1;i<checkpoints.length;i++){
  const a=checkpoints[i-1],b=checkpoints[i],c=matched[i-1],d=matched[i];
  const fromM=hp[a].alongM,toM=hp[b].alongM,hs=h.rows,ls=l.rows;
  if(![hs[a].alt,hs[b].alt,ls[c].alt,ls[d].alt].every(x=>valid(x,-500,9000)))continue;
  const riseM=hs[b].alt-hs[a].alt,liveRise=ls[d].alt-ls[c].alt;
  if(Math.abs(riseM-liveRise)>policy.altitudeAgreementM||Math.abs(riseM)>.3*(toM-fromM))continue;
  const historicalSide=summarize(hs,a,b,target),liveSide=summarize(ls,c,d,target);
  if(!historicalSide||!liveSide)continue;
  // Suppress sensor metrics for a common segment if either side lacks complete coverage.
  if(historicalSide.heartSeconds!==historicalSide.movingS||liveSide.heartSeconds!==liveSide.movingS){for(const s of [historicalSide,liveSide]){s.heartSeconds=0;s.heartMean=null}}
  if(historicalSide.cadenceSeconds!==historicalSide.pedalingSeconds||liveSide.cadenceSeconds!==liveSide.pedalingSeconds){for(const s of [historicalSide,liveSide]){s.cadenceSeconds=0;s.cadenceMean=null;s.inTargetSeconds=0}}
  segments.push({fromM,toM,riseM,qualified:true,sameOrderedSegmentReviewed:true,historical:historicalSide,live:liveSide});
 }
 ck(active(),'interrupted');
 const bilan=compareSport({mode,referenceId:historical.id,liveId:live.id,route:{source:'simulation-fixture',lengthM:h.trace.lengthM,referenceId:historical.id,liveId:live.id},segments,context:{...context,commonCadenceTargetReviewed:target!==null&&context.commonCadenceTargetReviewed===true}});
 return {schema:'R18F-paired-fit-v1',status:bilan.status,reason:bilan.reason,pairedSegments:segments.length,bilan,simulation:true,activePrescription:false,referenceApproved:false};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,reason:r.reason,pairedSegments:r.pairedSegments,simulation:true,activePrescription:false,referenceApproved:false,privateValuesExported:false}}
