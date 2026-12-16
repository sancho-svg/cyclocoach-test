// R12O: bounded local road candidate, never modifies GPX or activates navigation.
import {buildRoadNetwork} from './road.mjs';
import {meters} from '../route.mjs';
const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=75&&Math.abs(p.lon)<=180;
const MAX_ELEMENTS=50000,MAX_EDGES=200000,MAX_EXPANSIONS=250000,MAX_HOPS=256;
const publicResult=(status,extra={})=>({status,...extra,originalModified:false,routeGuidanceActive:false,continuityProven:false,roadRealityVerified:false,coordinatesExported:false});
function makeHeap(){
 const a=[];return {get length(){return a.length},push(x){let i=a.length;a.push(x);while(i){const p=(i-1)>>1;if(a[p].d<=x.d)break;a[i]=a[p];i=p}a[i]=x},pop(){const head=a[0],x=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&a[j+1].d<a[j].d)j++;if(a[j].d>=x.d)break;a[i]=a[j];i=j}a[i]=x}return head}};
}
export function prepareGapNetwork(elements){
 if(!Array.isArray(elements))return publicResult('invalid-network');
 if(elements.length>MAX_ELEMENTS)return publicResult('network-limit',{limitReason:'element-count'});
 // A package must not contain duplicate IDs or malformed topology. Missing nodes are still rejected by the existing road builder.
 const ids=new Set();
 for(const x of elements){if(!x||!['node','way','relation'].includes(x.type)||!Number.isSafeInteger(x.id)||ids.has(x.type+':'+x.id))return publicResult('invalid-network');ids.add(x.type+':'+x.id);if(x.type==='way'&&(!Array.isArray(x.nodes)||!x.nodes.every(Number.isSafeInteger)))return publicResult('invalid-network');if(x.type==='relation'&&(!Array.isArray(x.members)||!x.members.every(m=>m&&Number.isSafeInteger(m.ref)&&['node','way','relation'].includes(m.type))))return publicResult('invalid-network');if(x.type==='node'&&!valid(x))return publicResult('invalid-network')}
 // Limit input work before invoking existing OSM evidence builder.
 const rawEdges=elements.reduce((n,x)=>n+(x.type==='way'?Math.max(0,x.nodes.length-1)*2:0),0);
 if(rawEdges>MAX_EDGES)return publicResult('network-limit',{limitReason:'directed-edge-count'});
 if(elements.some(x=>x.type==='way'&&x.nodes.length>20000))return publicResult('network-limit',{limitReason:'way-node-count'});
 let graph;try{graph=buildRoadNetwork(elements)}catch{return publicResult('invalid-network')}
 const eligible=new Set(graph.edges.flatMap(e=>[e.fromNode,e.toNode]));
 const grid=new Map(),cell=0.001,key=(i,j)=>i+':'+j;
 for(const id of eligible){const p=graph.nodes.get(id),k=key(Math.floor(p.lat/cell),Math.floor(p.lon/cell));if(!grid.has(k))grid.set(k,[]);grid.get(k).push(id)}
 const stats={elements:elements.length,rawDirectedEdges:rawEdges,eligibleDirectedEdges:graph.edges.length,eligibleNodes:eligible.size,rejected:{...graph.rejected},missingNodeReferences:graph.rejected.missingNode};
 return {status:'prepared',stats,propose(a,b){
 if(!valid(a)||!valid(b))return publicResult('invalid-endpoints');
 const straight=meters(a,b);
 if(straight<=500||straight>10000)return publicResult('gap-outside-prototype');
 const snap=p=>{const ids=[],i=Math.floor(p.lat/cell),j=Math.floor(p.lon/cell);
 for(let x=i-1;x<=i+1;x++)for(let y=j-1;y<=j+1;y++)for(const id of grid.get(key(x,y))??[])if(meters(p,graph.nodes.get(id))<=15)ids.push(id);
 return ids};
 const aa=snap(a),bb=snap(b);
 if(aa.length!==1||bb.length!==1)return publicResult(aa.length>1||bb.length>1?'ambiguous-endpoint':'endpoint-not-covered');
 if(aa[0]===bb[0])return publicResult('endpoint-not-covered');
 const start=aa[0],end=bb[0],maxLength=straight*2.5;
 const edgeKey=e=>e.wayId+':'+e.fromNode+':'+e.toNode;
 let expansions=0;
 function shortest(ban=null){
  const dist=new Map([[start,0]]),previous=new Map(),heap=makeHeap();heap.push({id:start,d:0});
  while(heap.length){
   const {id,d}=heap.pop();if(d!==dist.get(id))continue;
   if(++expansions>MAX_EXPANSIONS)throw Error('budget');
   if(id===end){const edges=[];let v=end;while(v!==start){const e=previous.get(v);if(!e||edges.length>=MAX_HOPS)throw Error('budget');edges.push(e);v=e.fromNode}return {length:d,edges:edges.reverse()}}
   for(const e of graph.adjacency.get(id)??[]){
    if(edgeKey(e)===ban)continue;
    const nd=d+e.length;if(nd>maxLength||nd>=(dist.get(e.toNode)??Infinity))continue;
    dist.set(e.toNode,nd);previous.set(e.toNode,e);heap.push({id:e.toNode,d:nd});
   }
  }return null;
 }
 try{
  const path=shortest();if(!path)return publicResult('no-admissible-path');
  // Any different simple admissible route must omit at least one edge of this shortest path.
  for(const e of path.edges)if(shortest(edgeKey(e)))return publicResult('multiple-candidates');
  // No road geometry, IDs or distances leave this summary. Candidate is not an accepted route.
  return publicResult('single-candidate-in-package',{edgeCount:path.edges.length,source:'OpenStreetMap',packageCompletenessProven:false,requiresLocalReview:true,originalAlignmentProven:false});
 }catch{return publicResult('search-budget-limit')}
}};
}
export function proposeGap(elements,a,b){const p=prepareGapNetwork(elements);return p.status==='prepared'?p.propose(a,b):p;}
