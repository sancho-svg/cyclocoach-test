// R13P: local profile on the exact longitudinal distance basis of R12N.
// R13N consumes the result, not a second cadence table. Shadow only.
import {prepareTrace} from '../banc-r12n-recovery/matching.mjs';
export const DISTANCE_BASIS='R12N-local-equirectangular-v1';
export const PROFILE_RULES=Object.freeze({portionM:100,maxAltitudeEdgeM:250,minPortionGrade:1,maxGrade:35,minClimbM:300,minGainM:15,minMeanGrade:2});
const R=6371000,rad=Math.PI/180,finite=Number.isFinite,eleOK=x=>finite(x)&&x>=-500&&x<=9000;
const text=x=>typeof x==='string'&&x.length>0&&x.length<=128;
export function prepareAscentPlan(item,{routeKey,prescriptionId}={}){
 if(!text(routeKey)||!text(prescriptionId))throw Error('missing-reference');
 const model=prepareTrace(item),pts=item.segments[0],Q=PROFILE_RULES;
 let lo=90,hi=-90,w=180,e=-180;
 for(const p of pts){lo=Math.min(lo,p.lat);hi=Math.max(hi,p.lat);w=Math.min(w,p.lon);e=Math.max(e,p.lon)}
 const lat0=(lo+hi)/2,lon0=(w+e)/2,scale=R*rad,c=Math.cos(lat0*rad);
 const xy=p=>({x:(p.lon-lon0)*scale*c,y:(p.lat-lat0)*scale});
 let total=0;const edges=[];
 for(let i=1;i<pts.length;i++){
  const a=pts[i-1],b=pts[i],u=xy(a),v=xy(b),d=Math.hypot(u.x-v.x,u.y-v.y);
  if(d===0){if(a.ele!==b.ele)throw Error('conflicting-altitude-at-duplicate');continue}
  edges.push({start:total,end:total+d,d,a:a.ele,b:b.ele,known:d<=Q.maxAltitudeEdgeM&&eleOK(a.ele)&&eleOK(b.ele)});total+=d;
 }
 if(Math.abs(total-model.approximateLengthM)>1e-6)throw Error('distance-reference-mismatch');
 const climbs=[],segments=[];let run=[],cursor=0,knownM=0;
 const flush=()=>{if(!run.length)return;const a=run[0],b=run.at(-1),length=b.end-a.start,gain=b.b-a.a;
  if(length>=Q.minClimbM-1e-6&&gain>=Q.minGainM-1e-6&&100*gain/length>=Q.minMeanGrade-1e-9){
   if(climbs.length>=1000||run.length>=10000)throw Error('climb-limit');
   climbs.push({id:'climb-'+(climbs.length+1),startM:a.start,endM:b.end,profileReliable:true,profile:[{m:a.start,ele:a.a},...run.map(s=>({m:s.end,ele:s.b}))]});
  }run=[];
 };
 const altitude=(edge,m)=>edge.a+(edge.b-edge.a)*Math.max(0,Math.min(1,(m-edge.start)/edge.d));
 if(total>500000)throw Error('profile-distance-limit');
 for(let start=0;start<total-1e-6;start+=Q.portionM){
  const end=Math.min(total,start+Q.portionM);
  while(cursor<edges.length-1&&edges[cursor].end<=start+1e-8)cursor++;
  let j=cursor,known=edges[j].known;
  while(j<edges.length-1&&edges[j].end<end-1e-8){j++;known=known&&edges[j].known}
  const a=known?altitude(edges[cursor],start):null,b=known?altitude(edges[j],end):null;
  const grade=known&&end-start>=30?100*(b-a)/(end-start):null;
  const usable=finite(grade)&&Math.abs(grade)<=Q.maxGrade;
  const s={start,end,a,b,grade:usable?grade:null};segments.push(s);
  if(usable)knownM+=end-start;
  if(usable&&grade>=Q.minPortionGrade){run.push(s)}else flush();
 }
 flush();
 return {routeKey,prescriptionId,distanceBasis:DISTANCE_BASIS,climbs,summary:{distanceM:total,profileCoverage:knownM/total,portions:segments.length,climbs:climbs.length,coordinatesExported:false,routeGuidanceActive:false,terrainValidated:false}};
}
