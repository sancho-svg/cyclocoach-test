// R12B: geometric replay of a selected local trace. Generated positions are NOT GPS measurements.
import {prepareTrace,createMatcher} from '../banc-r12a-gps/matching.mjs';
import {metres} from '../h5d810/h6g3g6c46-gpx.mjs';
export function replayTrace(item){
 const model=prepareTrace(item),points=item.segments[0],edges=[];let total=0;
 for(let i=1;i<points.length;i++){const length=metres(points[i-1],points[i]);if(length>0){edges.push({a:points[i-1],b:points[i],start:total,length});total+=length}}
 const span=Math.min(480,total),starts=[0,Math.max(0,(total-span)/2),Math.max(0,total-span)].filter((x,i,a)=>i===0||x-a[i-1]>1);
 const result={schema:'R12B-geometric-replay-v1',windows:starts.length,observations:0,matched:0,ambiguous:0,offTrace:0,review:0,rejected:0,acquiring:0,syntheticPositions:true,gpsAccuracyValidated:false,originalModified:false,coordinatesExported:false,routeGuidanceActive:false,recalculationActive:false};
 for(const start of starts){
  const matcher=createMatcher(model);let edge=0;const end=Math.min(total,start+span),samples=Math.max(1,Math.ceil((end-start)/8));
  for(let n=0;n<=samples;n++){
   const along=start+(end-start)*n/samples;
   while(edge<edges.length-1&&edges[edge].start+edges[edge].length<along)edge++;
   const e=edges[edge],fraction=Math.max(0,Math.min(1,(along-e.start)/e.length)),t=1700000000000+n*1000;
   const f={lat:e.a.lat+(e.b.lat-e.a.lat)*fraction,lon:e.a.lon+(e.b.lon-e.a.lon)*fraction,t,accuracy:4},r=matcher.observe(f,t);
   result.observations++;
   if(r.kind==='matched-shadow')result.matched++;else if(r.kind==='ambiguous')result.ambiguous++;else if(r.kind==='off-trace')result.offTrace++;else if(r.kind.endsWith('-review'))result.review++;else if(['acquiring','reacquiring'].includes(r.kind))result.acquiring++;else result.rejected++;
  }
 }
 if(result.matched+result.ambiguous+result.offTrace+result.review+result.rejected+result.acquiring!==result.observations)throw Error('Comptages divergents');
 return result;
}
