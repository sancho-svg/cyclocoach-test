// R18G — geometry screening, not proof of road identity or sporting comparability.
import {distance} from '../banc-r17a-fantome-chronologie/timeline.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
export const policy=Object.freeze({endpointM:20,corridorM:15,progressWindowM:40,lengthRatio:.03,maxCandidates:32,maxPoints:300000,maxChecks:4000000});
export function screenPairs(traces,{active=()=>true}={}){
 ck(Array.isArray(traces)&&active(),'interrupted');
 const out={candidates:traces.length,pairsExamined:0,potentialSameDirection:0,endpointRejected:0,lengthRejected:0,geometryRejected:0,complete:false,routeIdentityProven:false,referenceApproved:false};
 if(traces.length>policy.maxCandidates||traces.reduce((n,t)=>n+t.points.length,0)>policy.maxPoints)return {...out,reason:'inventory-capacity'};
 for(const t of traces){
  ck(t?.schema==='R17V-observed-section-v1'&&t.gaps.length===0&&t.points.length>=2&&t.lengthM>=1000,'unqualified-trace');
  ck(t.points[0].alongM===0&&t.points.at(-1).alongM===t.lengthM,'invalid-endpoints');
  for(let i=0;i<t.points.length;i++){const p=t.points[i];ck(Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180&&Number.isFinite(p.alongM)&&(!i||p.alongM>=t.points[i-1].alongM),'invalid-point')}
 }
 const matches=[];let checks=0;
 function d(a,b){if(++checks>policy.maxChecks)return null;if(checks%1024===0)ck(active(),'interrupted');return distance(a,b)}
 function ordered(a,b){
  let low=0,last=0;
  for(const p of a.points){
   const expected=p.alongM*b.lengthM/a.lengthM;
   while(low<b.points.length&&b.points[low].alongM<expected-policy.progressWindowM)low++;
   let best=-1,bestD=Infinity;
   for(let j=Math.max(low,last);j<b.points.length&&b.points[j].alongM<=expected+policy.progressWindowM;j++){
    const v=d(p,b.points[j]);if(v===null)return null;
    if(v<bestD){bestD=v;best=j}
   }
   if(best<0||bestD>policy.corridorM)return false;
   last=best;
  }
  return true;
 }
 for(let i=0;i<traces.length;i++)for(let j=i+1;j<traces.length;j++){
  ck(active(),'interrupted');const a=traces[i],b=traces[j];
  if(Math.abs(a.lengthM-b.lengthM)/Math.max(a.lengthM,b.lengthM)>policy.lengthRatio){out.lengthRejected++;out.pairsExamined++;continue}
  const start=d(a.points[0],b.points[0]),end=d(a.points.at(-1),b.points.at(-1));
  if(start===null||end===null)return {...out,reason:'work-budget'};
  if(start>policy.endpointM||end>policy.endpointM){out.endpointRejected++;out.pairsExamined++;continue}
  const forward=ordered(a,b),reverse=forward===true?ordered(b,a):forward;
  if(forward===null||reverse===null)return {...out,reason:'work-budget'};
  if(forward&&reverse){out.potentialSameDirection++;matches.push([i,j])}else out.geometryRejected++;
  out.pairsExamined++;
 }
 ck(active(),'interrupted');return {...out,complete:true,reason:null,privateMatches:matches};
}
