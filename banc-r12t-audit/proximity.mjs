// Diagnostic only. Roads excluded by the strict router remain excluded.
import {buildRoadNetwork} from '../banc-r12r-audit/road.mjs';
import {createAnchorIndex} from '../banc-r12s-audit/anchor.mjs';
const R=6371000*Math.PI/180,classes=['unknown-surface','other-surface','asphalt-excluded'];
export function inspectUncovered(item,elements){
 const graph=buildRoadNetwork(elements),strict=createAnchorIndex(graph),nodes=graph.nodes;
 const allowed=new Set(graph.edges.map(e=>e.wayId+':'+Math.min(e.fromNode,e.toNode)+':'+Math.max(e.fromNode,e.toNode)));
 const segments=[];
 for(const w of elements)if(w.type==='way')for(let i=1;i<w.nodes.length;i++){
  const u=w.nodes[i-1],v=w.nodes[i],a=nodes.get(u),b=nodes.get(v);
  if(!a||!b||allowed.has(w.id+':'+Math.min(u,v)+':'+Math.max(u,v)))continue;
  const surface=w.tags?.surface;
  segments.push({a,b,kind:!surface?'unknown-surface':surface==='asphalt'?'asphalt-excluded':'other-surface'});
 }
 const counts={uncoveredEndpoints:0,nearExcluded:0,noMappedSegmentWithin15m:0,byEvidence:Object.fromEntries(classes.map(k=>[k,0]))};
 const pts=item.segments[0];let lo=90,hi=-90;
 for(const p of pts){lo=Math.min(lo,p.lat);hi=Math.max(hi,p.lat)}
 const cos=Math.cos((lo+hi)/2*Math.PI/180);
 function check(p){
  if(strict.project(p).kind!=='uncovered')return;
  counts.uncoveredEndpoints++;
  const kinds=new Set(),c=Math.cos(p.lat*Math.PI/180);
  for(const s of segments){
   const ax=(s.a.lon-p.lon)*R*c,ay=(s.a.lat-p.lat)*R,bx=(s.b.lon-p.lon)*R*c,by=(s.b.lat-p.lat)*R;
   if(Math.min(ax,bx)>15||Math.max(ax,bx)<-15||Math.min(ay,by)>15||Math.max(ay,by)<-15)continue;
   const dx=bx-ax,dy=by-ay,den=dx*dx+dy*dy;if(!den)continue;
   const t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/den));
   if(Math.hypot(ax+t*dx,ay+t*dy)<=15)kinds.add(s.kind);
  }
  if(kinds.size){counts.nearExcluded++;for(const k of kinds)counts.byEvidence[k]++}
  else counts.noMappedSegmentWithin15m++;
 }
 for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];if(Math.hypot((b.lat-a.lat)*R,(b.lon-a.lon)*R*cos)>500){check(a);check(b)}}
 return {...counts,radiusM:15,evidenceCountsMayOverlap:true,nearbyRoadIdentityProven:false,coordinatesExported:false};
}
