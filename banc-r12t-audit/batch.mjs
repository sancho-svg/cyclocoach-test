import {prepareGapNetwork} from '../banc-r12s-audit/candidate.mjs';
import {inspectCoverage} from '../banc-r12l-replay/coverage.mjs';
import {inspectUncovered} from './proximity.mjs';
export const PUBLIC_BBOX='49.02,0.08,49.22,0.36';
export function publicQuery(){return '[out:json][timeout:35];way["highway"~"^(residential|tertiary|secondary|primary|unclassified|living_street|service|cycleway)$"]('+PUBLIC_BBOX+')->.roads;(.roads;node(w.roads);rel(bw.roads)["type"~"^restriction"];);out body qt;';}
export function auditGaps(item,elements){
 const c=inspectCoverage(item),out={schema:'R12T-gap-audit-v1',status:'not-applicable',gaps:c.sparseEdges,checkedGaps:0,modes:null,originalModified:false,coordinatesExported:false,routeGuidanceActive:false,continuityProven:false,networkCompletenessProven:false,roadRealityVerified:false};
 if(c.status!=='sparse-edges')return out;
 if(c.sparseEdges>64)return {...out,status:'gap-budget-limit'};
 const network=prepareGapNetwork(elements);
 if(network.status!=='prepared')return {...out,status:network.status,limitReason:network.limitReason??null};
 const pts=item.segments[0];let lo=90,hi=-90;for(const p of pts){lo=Math.min(lo,p.lat);hi=Math.max(hi,p.lat)}
 const scale=6371000*Math.PI/180,cos=Math.cos((lo+hi)/2*Math.PI/180),modes={forward:{},reverse:{}},anchorCounts={forward:{},reverse:{}};
 for(let i=1;i<pts.length;i++){
  const a=pts[i-1],b=pts[i];if(Math.hypot((b.lat-a.lat)*scale,(b.lon-a.lon)*scale*cos)<=500)continue;
  for(const [k,x,y] of [['forward',a,b],['reverse',b,a]]){
   const r=network.propose(x,y);modes[k][r.status]=(modes[k][r.status]||0)+1;
   for(const kind of Object.values(r.anchorKinds??{}))anchorCounts[k][kind]=(anchorCounts[k][kind]||0)+1;
  }
  out.checkedGaps++;
 }
 if(out.checkedGaps!==out.gaps)throw Error('coverage mismatch');
 return {...out,status:'audit-complete',modes,anchorCounts,networkStats:network.stats,uncoveredEvidence:inspectUncovered(item,elements)};
}
