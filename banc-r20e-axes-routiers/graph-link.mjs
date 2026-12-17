// Geometry association with strictly filtered R19E/R19D graph, never route/grade authorization.
import {verifyPack,buildCandidateGraph} from '../banc-r19e-cartes-multizones/package.mjs';
import {PROFILE} from '../banc-r19e-cartes-multizones/policy.mjs';
import {importRoadSource} from './source.mjs';
import {forward,inverse} from './lambert93.mjs';
import {buildProfile} from '../banc-r20a-profil-altimetrique/profile.mjs';
const RADIUS=6,CELL=25,MAX_ENTRIES=2000000,MAX_EDGES=50000,MAX_PACK_BYTES=32*1024*1024,MAX_CANDIDATE_POINTS=200000;
const finite=Number.isFinite,enc=new TextEncoder(),key=(x,y)=>x+':'+y,inside=(b,x,y,r=0)=>x>=b[0]+r&&x<=b[2]-r&&y>=b[1]+r&&y<=b[3]-r;
const no=reason=>({reason,candidate:null,qualified:false,productionApproved:false,target:null});
function indexSource(p){
 const grid=new Map();let total=0;const [x0,y0,x1,y1]=p.bbox;for(const f of p.features)for(const s of f.segments){const minx=Math.max(x0,Math.min(s.a[0],s.b[0])-RADIUS),maxx=Math.min(x1,Math.max(s.a[0],s.b[0])+RADIUS),miny=Math.max(y0,Math.min(s.a[1],s.b[1])-RADIUS),maxy=Math.min(y1,Math.max(s.a[1],s.b[1])+RADIUS);if(minx>maxx||miny>maxy)continue;
  for(let i=Math.floor(minx/CELL);i<=Math.floor(maxx/CELL);i++)for(let j=Math.floor(miny/CELL);j<=Math.floor(maxy/CELL);j++){if(++total>MAX_ENTRIES)throw Error('spatial-index-budget');const k=key(i,j);if(!grid.has(k))grid.set(k,[]);grid.get(k).push({f,s});}}
 return grid;
}
function hits(grid,x,y,ux,uy){
 const found=[];for(const {f,s} of grid.get(key(Math.floor(x/CELL),Math.floor(y/CELL)))??[]){
  // Only similarly directed axes can be matched. At right-angle crossings, no transition is inferred.
  if(Math.abs((s.dx*ux+s.dy*uy)/s.len)<Math.cos(Math.PI/6))continue;
  const t=((x-s.a[0])*s.dx+(y-s.a[1])*s.dy)/(s.len*s.len);if(t<0||t>1)continue;
  const distance=Math.hypot(x-s.a[0]-t*s.dx,y-s.a[1]-t*s.dy);if(distance>RADIUS)continue;
  found.push({f,s,t,distance,chain:s.s+t*s.len,alt:finite(s.a[2])&&finite(s.b[2])?s.a[2]+t*(s.b[2]-s.a[2]):null});
 }
 found.sort((a,b)=>a.distance-b.distance);if(!found.length)return {reason:'no-axis'};
 const best=found[0];if(found.some(h=>h.f.id!==best.f.id||Math.abs(h.chain-best.chain)>2))return {reason:'ambiguous-axis'};
 if(best.f.reason!=='candidate-axis-unreviewed')return {reason:'axis-'+best.f.reason};
 if(best.s.len>40||!finite(best.alt)||Math.abs(100*(best.s.b[2]-best.s.a[2])/best.s.len)>25)return {reason:'sparse-or-incoherent-axis-z'};
 return {reason:'candidate-projection',...best};
}
function structure(tags){return ['bridge','tunnel','embankment','cutting','ford','covered','location'].some(k=>tags[k]!=null&&tags[k]!=='no'&&!(k==='location'&&tags[k]==='surface'))||tags.layer!=null&&tags.layer!=='0'||tags.level!=null&&tags.level!=='0';}
function associate(grid,bbox,a,b,tags){
 if(structure(tags))return no('structure-unreviewed');
 const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);if(len<3||len>500)return no('edge-length-unreviewed');
 if(!inside(bbox,...a,RADIUS)||!inside(bbox,...b,RADIUS))return no('outside-inner-source-box');
 const n=Math.ceil(len/5),rows=[];let axis=null,dir=0;
 for(let i=0;i<=n;i++){const t=i/n,x=a[0]+dx*t,y=a[1]+dy*t,h=hits(grid,x,y,dx/len,dy/len);if(h.reason!=='candidate-projection')return no(h.reason);if(axis!==null&&h.f.id!==axis)return no('axis-changed');
  if(rows.length){const step=h.chain-rows.at(-1).chain;if(Math.abs(step)<.1||Math.abs(step)>len/n*1.6+1)return no('axis-chain-discontinuity');if(dir===0)dir=Math.sign(step);else if(Math.sign(step)!==dir)return no('axis-chain-reversed');}
  axis=h.f.id;rows.push({x,y,alt:h.alt,chain:h.chain,distance:h.distance,precision:h.f.declaredVerticalPrecisionM,hprecision:h.f.declaredHorizontalPrecisionM});}
 const points=rows.map(({x,y,alt})=>({...inverse(x,y),alt}));let p;
 try{p=buildProfile(points,{source:'cartographic-unreviewed'});}catch{return no('candidate-profile-refused');}
 if(p.summary.breaks||p.summary.parts!==1||p.summary.productionApproved!==false)return no('candidate-profile-refused');
 const grade=100*(points.at(-1).alt-points[0].alt)/len;
 if(!finite(grade)||Math.abs(grade)>25)return no('edge-grade-incoherent');
 // Diagnostic average along graph edge only. The declared precision is not a bound of error.
 return {reason:'unreviewed-graph-axis-candidate',candidate:{axisId:axis,axisStartM:rows[0].chain,axisEndM:rows.at(-1).chain,chainDirection:dir,points,edgeMeanPercent:grade,edgeLengthProjectedM:len,declaredVerticalPrecisionM:rows[0].precision,declaredHorizontalPrecisionM:rows[0].hprecision,maxOffsetM:Math.max(...rows.map(p=>p.distance)),verticalToleranceM:null,source:'cartographic-unreviewed',qualified:false,productionApproved:false,target:null},qualified:false,productionApproved:false,target:null};
}
// Pack verification and graph construction here are mandatory; do not accept caller-provided eligibility flags.
export async function bindRoadCandidates(raw,manifest,packRaws){
 if(!Array.isArray(packRaws)||packRaws.length<1||packRaws.length>16||packRaws.some(x=>typeof x!=='string')||packRaws.reduce((s,x)=>s+enc.encode(x).length,0)>MAX_PACK_BYTES)throw Error('graph-pack-budget');
 const source=await importRoadSource(raw,manifest),bodies=[];for(const p of packRaws)bodies.push((await verifyPack(p)).body);
 const graph=buildCandidateGraph(bodies);if(graph.profile!==PROFILE||graph.routingAuthorized!==false||graph.routeGuidanceActive!==false||graph.edges.length>MAX_EDGES)throw Error('invalid-candidate-graph');
 const wayTags=new Map();for(const pack of bodies)for(const e of pack.elements)if(e.type==='way')wayTags.set(e.id,e.tags);
 const grid=indexSource(source),links=[],reasons={};let countInBox=0,totalPoints=0;
 for(const edge of graph.edges){let a,b;const p=graph.nodes.get(edge.from),q=graph.nodes.get(edge.to);try{a=forward(p.lat,p.lon);b=forward(q.lat,q.lon);}catch{continue;}
  if(!inside(source.bbox,...a)||!inside(source.bbox,...b))continue;countInBox++;
  const r=associate(grid,source.bbox,a,b,wayTags.get(edge.wayId)??{});reasons[r.reason]=(reasons[r.reason]??0)+1;
  if(r.candidate){totalPoints+=r.candidate.points.length;if(totalPoints>MAX_CANDIDATE_POINTS)throw Error('candidate-point-budget');links.push({from:edge.from,to:edge.to,wayId:edge.wayId,qualification:edge.qualification,...r.candidate});}
 }
 const joined=joinCandidates(links);
 return {sourceHash:source.sourceHash,sourceAudit:source.audit,graphAudit:{graphProfile:graph.profile,graphDataset:graph.dataset,graphSnapshot:graph.snapshot,edges:graph.edges.length,edgesWithinBox:countInBox,rejectedGraphWays:graph.rejected,linkReasons:reasons,candidates:links.length,candidatePoints:totalPoints,joined:joined.audit,networkCompletenessProven:false,realSlopeQualified:false,routingAuthorized:false,productionApproved:false,target:null},links,chains:joined.chains};
}

// Join only contiguous graph edges on the very same source feature, way, and direction.
// A gap, fork, reverse, source change, or inconsistent height terminates the chain.
function joinCandidates(links){
 const from=new Map(),to=new Map(),next=new Map(),prev=new Map(),seen=new Set(),chains=[];
 const k=(l,n)=>[l.wayId,l.axisId,l.chainDirection,n].join(':');
 for(const l of links){for(const [m,id] of [[from,l.from],[to,l.to]]){const key=k(l,id);if(!m.has(key))m.set(key,[]);m.get(key).push(l);}}
 const compatible=(a,b)=>a!==b&&a.to===b.from&&a.from!==b.to&&a.wayId===b.wayId&&a.axisId===b.axisId&&a.chainDirection===b.chainDirection&&Math.abs(a.axisEndM-b.axisStartM)<=.25&&Math.abs(a.points.at(-1).alt-b.points[0].alt)<=.1&&Math.abs(a.points.at(-1).lat-b.points[0].lat)<1e-8&&Math.abs(a.points.at(-1).lon-b.points[0].lon)<1e-8;
 let forks=0;
 for(const a of links){const succ=(from.get(k(a,a.to))??[]).filter(b=>compatible(a,b)),pred=(to.get(k(a,a.from))??[]).filter(b=>compatible(b,a));if(succ.length===1)next.set(a,succ[0]);else if(succ.length>1)forks++;if(pred.length===1)prev.set(a,pred[0]);else if(pred.length>1)forks++;}
 const successor=a=>{const b=next.get(a);return b&&prev.get(b)===a?b:null;},predecessor=a=>{const b=prev.get(a);return b&&next.get(b)===a?b:null;};
 let refused=0;
 for(const start of links){if(seen.has(start)||predecessor(start))continue;let cur=start,points=[],edges=[],nodeIds=new Set([cur.from]),last=null;
  while(cur&&!seen.has(cur)){
   if(nodeIds.has(cur.to)){refused++;break;} nodeIds.add(cur.to);seen.add(cur);points.push(...(points.length?cur.points.slice(1):cur.points));edges.push({from:cur.from,to:cur.to});last=cur;cur=successor(cur);
   if(points.length>=20000){refused++;break;}
  }
  if(edges.length<2||points.length>20000)continue;
  try{const p=buildProfile(points,{source:'cartographic-unreviewed'});if(p.summary.breaks||p.summary.parts!==1){refused++;continue;}chains.push({wayId:start.wayId,axisId:start.axisId,from:start.from,to:last.to,edges,points,lengthM:p.summary.lengthM,source:'cartographic-unreviewed',verticalToleranceM:null,qualified:false,productionApproved:false,target:null});}catch{refused++;}
 }
 return {chains,audit:{chains:chains.length,edgesJoined:chains.reduce((n,c)=>n+c.edges.length,0),maxLengthM:Math.max(0,...chains.map(c=>c.lengthM)),unvisited:links.length-seen.size,refused,forks,productionApproved:false}};
}
