// R18A — compare elapsed times at the same reviewed course position.
// Fixture only. Never remove voluntary, presumed, or unknown stops from elapsed time.
// Bounds are retained; no historical cause is inferred from FIT timer events.
const ck=(x,m)=>{if(!x)throw Error(m)},int=Number.isSafeInteger;
const range=(v,a,b)=>int(v)&&v>=a&&v<=b;
const bound=(v,a,b)=>Array.isArray(v)&&v.length===2&&range(v[0],a,b)&&range(v[1],v[0],b);
const MAX=86400000;
function inspect(side){
 ck(side?.source==='simulation-fixture'&&bound(side.elapsedMs,0,MAX)&&Array.isArray(side.stops)&&side.stops.length<=2000&&typeof side.coverageReviewed==='boolean','invalid-clock');
 let previousEnd=0,min=0,max=0,unqualified=false,activeStop=false;
 for(const e of side.stops){
  ck(e?.source==='simulation-fixture'&&range(e.startMs,previousEnd,MAX)&&range(e.endMs,e.startMs+1,MAX)&&bound(e.durationMs,0,e.endMs-e.startMs)&&['traffic','voluntary-rest','presumed-pause','ordinary','unknown'].includes(e.cause)&&typeof e.causeVerified==='boolean'&&typeof e.stationaryVerified==='boolean'&&typeof e.closed==='boolean','invalid-stop');
  previousEnd=e.endMs;
  if(e.startMs>side.elapsedMs[1])continue;
  // Do not deduct an episode intersecting an uncertain observation boundary.
  if(!e.closed||e.endMs>side.elapsedMs[0]){activeStop=true;continue}
  if(e.cause==='traffic'){
   if(!e.causeVerified||!e.stationaryVerified||e.durationMs[0]<=0){unqualified=true;continue}
   min+=e.durationMs[0];max+=e.durationMs[1];
  }else if(e.cause==='unknown'||!e.causeVerified){unqualified=true}
 }
 ck(max<=side.elapsedMs[0],'deduction-exceeds-elapsed');
 return {raw:[...side.elapsedMs],removed:[min,max],adjusted:[side.elapsedMs[0]-max,side.elapsedMs[1]-min],eligible:side.coverageReviewed&&!unqualified&&!activeStop,activeStop};
}
export function compareAtProgress({mode,scope,historical,live,context}={}){
 ck(mode==='simulation'&&scope==='observed-section-only','simulation-required');
 const h=inspect(historical),l=inspect(live);
 const rawDeltaMs=[h.raw[0]-l.raw[1],h.raw[1]-l.raw[0]];
 const base={schema:'R18A-traffic-comparison-v1',rawDeltaMs,adjustedDeltaMs:null,direction:null,minimumDifferenceMs:null,trafficDeduction:{historical:h.removed,live:l.removed},realComparisonAuthorized:false,activePrescription:false,simulation:true};
 if(context?.sameOrderedPositionReviewed!==true||context.routeCertain!==true||context.safeContext!==true||context.moving!==true)return {...base,status:'comparison-suspended',reason:'context-unqualified'};
 if(!h.eligible||!l.eligible)return {...base,status:'comparison-suspended',reason:h.activeStop||l.activeStop?'stop-in-progress':'stop-evidence-unqualified'};
 const d=[h.adjusted[0]-l.adjusted[1],h.adjusted[1]-l.adjusted[0]];
 const direction=d[0]>0?'ahead':d[1]<0?'behind':null;
 return {...base,status:direction?'fixture-comparison':'difference-uncertain',reason:null,adjustedDeltaMs:d,direction,minimumDifferenceMs:direction?Math.min(...d.map(Math.abs)):null};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,reason:r.reason,differenceAvailable:r.direction!==null,simulation:true,realComparisonAuthorized:false,activePrescription:false,privateValuesExported:false}}
