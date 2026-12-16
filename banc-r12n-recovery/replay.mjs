// R12J: bounded synthetic traversal of a real GPX, in both directions. Not field evidence.
import {prepareTrace} from './matching.mjs';
import {createDirectionMatcher} from './direction.mjs';
import {metres} from '../h5d810/h6g3g6c46-gpx.mjs';
const T=1700000000000,STEP=8,MAX=25000;
export function replayDirections(item){
 const model=prepareTrace(item),pts=item.segments[0],edges=[];let total=0;
 for(let i=1;i<pts.length;i++){const length=metres(pts[i-1],pts[i]);if(length>0){edges.push({a:pts[i-1],b:pts[i],start:total,length});total+=length}}
 if(!Number.isFinite(total)||total<=0)throw Error('Trace non admissible');
 const steps=Math.max(1,Math.ceil(total/STEP));
 if(steps>MAX)throw Error('Trace trop longue pour replay complet');
 const modes={};
 for(const reverse of [false,true]){
  const matcher=createDirectionMatcher(model),counts={observations:0,expectedDirection:0,oppositeDirection:0,undeterminedMatched:0,unmatched:0,ambiguous:0,offTrace:0,review:0,rejected:0,acquiring:0};
  let edge=reverse?edges.length-1:0;
  for(let i=0;i<=steps;i++){
   const along=total*(reverse?1-i/steps:i/steps);
   if(reverse){while(edge>0&&edges[edge].start>along)edge--}else{while(edge<edges.length-1&&edges[edge].start+edges[edge].length<along)edge++}
   const e=edges[edge],f=Math.max(0,Math.min(1,(along-e.start)/e.length)),t=T+i*1000;
   const r=matcher.observe({lat:e.a.lat+(e.b.lat-e.a.lat)*f,lon:e.a.lon+(e.b.lon-e.a.lon)*f,accuracy:4,t,speed:total/steps},t);
   counts.observations++;
   if(r.kind==='matched-shadow'){
    if(r.direction==='undetermined')counts.undeterminedMatched++;
    else if(r.direction===(reverse?'backward':'forward'))counts.expectedDirection++;
    else counts.oppositeDirection++;
   }else{
    counts.unmatched++;
    if(r.kind==='ambiguous')counts.ambiguous++;else if(r.kind==='off-trace')counts.offTrace++;else if(r.kind.endsWith('-review'))counts.review++;else if(r.kind==='acquiring'||r.kind==='reacquiring')counts.acquiring++;else counts.rejected++;
   }
  }
  const s=matcher.summary();counts.localReacquisitions=s.localReacquisitions;
  if(!s.direction.countsConsistent||!s.quality.countsConsistent||counts.expectedDirection+counts.oppositeDirection+counts.undeterminedMatched+counts.unmatched!==counts.observations||counts.ambiguous+counts.offTrace+counts.review+counts.acquiring+counts.rejected!==counts.unmatched)throw Error('Comptages divergents');
  modes[reverse?'reverse':'forward']=counts;
 }
 return {schema:'R12N-direction-replay-v1',coverage:'complete-sampled-trace',syntheticPositions:true,modes,originalModified:false,coordinatesExported:false,privateProgressExported:false,gpsAccuracyValidated:false,directionProven:false,continuityAcrossResetsProven:false,routeGuidanceActive:false,recalculationActive:false};
}
