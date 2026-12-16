// R12M : simulations indépendantes, sans franchir les lacunes ni prouver la navigation.
import {inspectCoverage} from '../banc-r12l-replay/coverage.mjs';
import {metres} from '../h5d810/h6g3g6c46-gpx.mjs';
import {replayDirections} from './replay.mjs';
export function partialReplay(item){
 const c=inspectCoverage(item),out={schema:'R12N-partial-v1',status:'not-applicable',fragments:0,testedFragments:0,testedEdges:0,omittedSparseEdges:c.sparseEdges,omittedShortEdges:c.shortEdges,modes:null,syntheticPositions:true,originalModified:false,coordinatesExported:false,routeGuidanceActive:false,directionProven:false,crossFragmentAmbiguityValidated:false,continuityAcrossResetsProven:false};
 if(c.status!=='sparse-edges')return out;
 const pts=item.segments[0];let lo=90,hi=-90;
 for(const p of pts){lo=Math.min(lo,p.lat);hi=Math.max(hi,p.lat)}
 const scale=6371000*Math.PI/180,cos=Math.cos((lo+hi)/2*Math.PI/180);
 const groups=[];let run=[pts[0]],edges=0,length=0;
 function flush(){if(edges>0)groups.push({item:{type:'trace',segments:[run]},edges,length});}
 for(let i=1;i<pts.length;i++){
  const a=pts[i-1],b=pts[i],dist=Math.hypot((b.lat-a.lat)*scale,(b.lon-a.lon)*scale*cos);
  if(dist>500){flush();run=[b];edges=0;length=0}
  else {run.push(b);if(dist>0){edges++;length+=metres(a,b)}}
 }
 flush();out.fragments=groups.length;
 if(groups.length>256||groups.reduce((n,x)=>n+Math.ceil(x.length/8)+1,0)>25000){out.status='budget-limit';return out}
 const modes={forward:null,reverse:null};
 for(const x of groups){
  if(!inspectCoverage(x.item).eligible)continue;
  const r=replayDirections(x.item);
  for(const k of ['forward','reverse']){
   if(!modes[k])modes[k]={};
   for(const [key,value] of Object.entries(r.modes[k]))modes[k][key]=(modes[k][key]||0)+value;
  }
  out.testedFragments++;out.testedEdges+=x.edges;
 }
 out.omittedShortEdges=c.shortEdges-out.testedEdges;
 if(out.testedFragments){out.modes=modes;out.status='partial-complete'}else out.status='no-eligible-fragment';
 return out;
}
