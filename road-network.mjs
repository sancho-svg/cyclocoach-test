import {meters} from './route.mjs';
import {osmEdgeEvidence} from './surface-audit.mjs';
const valid=n=>n&&Number.isFinite(n.lat)&&Number.isFinite(n.lon)&&Math.abs(n.lat)<=90&&Math.abs(n.lon)<=180;
// Altitudes must come from an explicit elevation dataset, never inferred from missing values.
export function buildRoadNetwork(elements,elevations=new Map()){
 if(!Array.isArray(elements)||!(elevations instanceof Map))throw Error('Données réseau invalides');
 const nodes=new Map(elements.filter(e=>e.type==='node'&&valid(e)).map(e=>[e.id,{id:e.id,lat:e.lat,lon:e.lon,ele:Number.isFinite(elevations.get(e.id))?elevations.get(e.id):null,tags:e.tags??{}}]));
 const adjacency=new Map(),edges=[],rejected={surfaceOrAccess:0,unknownSurface:0,nonAsphalt:0,access:0,missingNode:0,barrier:0,restriction:0,geometry:0};
 // Conservative: exclude every way involved in a restriction until turn-aware routing exists.
 const restricted=new Set(elements.filter(e=>e.type==='relation'&&e.tags?.type?.startsWith('restriction')).flatMap(e=>(e.members??[]).filter(m=>m.type==='way').map(m=>m.ref)));
 const blocked=n=>Object.keys(n.tags).some(k=>k==='barrier'||k.includes(':conditional'))||['no','private','destination','customers'].some(v=>[n.tags.access,n.tags.bicycle,n.tags.vehicle].includes(v));
 for(const w of elements.filter(e=>e.type==='way')){
  const ids=w.nodes??[]; const pairs=[];
  for(let i=1;i<ids.length;i++)for(const [fromNode,toNode] of [[ids[i-1],ids[i]],[ids[i],ids[i-1]]])pairs.push({wayId:w.id,fromNode,toNode});
  const evidence=osmEdgeEvidence([w],pairs);
  pairs.forEach((p,i)=>{const a=nodes.get(p.fromNode),b=nodes.get(p.toNode),ev=evidence[i];
   if(!a||!b){rejected.missingNode++;return;}if(blocked(a)||blocked(b)){rejected.barrier++;return;}if(restricted.has(w.id)){rejected.restriction++;return;}
   if(!ev.verified||!ev.bicycleAllowed||ev.surface!=='asphalt'){rejected.surfaceOrAccess++;if(!ev.surface)rejected.unknownSurface++;else if(ev.surface!=='asphalt')rejected.nonAsphalt++;else rejected.access++;return;}
   const length=meters(a,b);if(!Number.isFinite(length)||length<=0){rejected.geometry++;return;}
   const gain=a.ele===null||b.ele===null?null:Math.max(0,b.ele-a.ele);
   const edge={...p,...ev,length,gain,grade:gain===null?null:100*(b.ele-a.ele)/length};edges.push(edge);if(!adjacency.has(a.id))adjacency.set(a.id,[]);adjacency.get(a.id).push(edge);
  });
 }
 return {nodes,edges,adjacency,rejected};
}
export function networkSummary(graph,origin){
 if(!valid(origin))throw Error('Départ invalide');
 const sectors=Object.fromEntries(['N','E','S','O'].map(k=>[k,{km:0,knownElevationKm:0,gain:0,edges:0}]));
 for(const e of graph.edges){const a=graph.nodes.get(e.fromNode),b=graph.nodes.get(e.toNode),y=(a.lat+b.lat)/2-origin.lat,x=((a.lon+b.lon)/2-origin.lon)*Math.cos(origin.lat*Math.PI/180);const k=Math.abs(y)>=Math.abs(x)?y>=0?'N':'S':x>=0?'E':'O';const s=sectors[k];s.km+=e.length/1000;s.edges++;if(e.gain!==null){s.knownElevationKm+=e.length/1000;s.gain+=e.gain;}}
 return sectors; // directed edge totals, not unique road mileage or achievable route gain
}
