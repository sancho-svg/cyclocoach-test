// R12S: conservative projection onto eligible directed road geometry, no inferred topology.
const scale=6371000*Math.PI/180;
const radius=15,margin=4;
const physical=e=>e.wayId+':'+Math.min(e.fromNode,e.toNode)+':'+Math.max(e.fromNode,e.toNode);
export function createAnchorIndex(graph){
 const edges=new Map();
 for(const e of graph.edges){const key=physical(e);if(!edges.has(key)){const u=Math.min(e.fromNode,e.toNode),v=Math.max(e.fromNode,e.toNode);edges.set(key,{key,u,v,a:graph.nodes.get(u),b:graph.nodes.get(v),length:e.length})}}
 function project(p){
  const found=new Map(),cos=Math.cos(p.lat*Math.PI/180);
  for(const s of edges.values()){
   const ax=(s.a.lon-p.lon)*scale*cos,ay=(s.a.lat-p.lat)*scale,bx=(s.b.lon-p.lon)*scale*cos,by=(s.b.lat-p.lat)*scale;
   if(Math.min(ax,bx)>radius||Math.max(ax,bx)<-radius||Math.min(ay,by)>radius||Math.max(ay,by)<-radius)continue;
   const dx=bx-ax,dy=by-ay,den=dx*dx+dy*dy;if(!den)continue;
   let t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/den));
   // Merge only actual common graph nodes; never merge coincident but disconnected ways.
   if(t*s.length<=.5)t=0;else if((1-t)*s.length<=.5)t=1;
   const d=Math.hypot(ax+t*dx,ay+t*dy);if(d>radius)continue;
   const node=t===0?s.u:t===1?s.v:null,k=node===null?'edge:'+s.key:'node:'+node;
   const row={kind:node===null?'segment':'node',node,key:s.key,t,d,u:s.u,v:s.v};
   if(!found.has(k)||found.get(k).d>d)found.set(k,row);
  }
  const candidates=[...found.values()].sort((a,b)=>a.d-b.d);
  if(!candidates.length)return {kind:'uncovered'};
  if(candidates.length>1&&candidates[1].d<=candidates[0].d+margin)return {kind:'ambiguous'};
  return candidates[0];
 }
 function overlay(a,b){
  const cuts=new Map();
  for(const [x,id] of [[a,'virtual-a'],[b,'virtual-b']])if(x.kind==='segment'){
   if(!cuts.has(x.key))cuts.set(x.key,[]);cuts.get(x.key).push({id,t:x.t});
  }
  const adjacency=new Map();
  for(const e of graph.edges){
   const c=cuts.get(physical(e));if(!c)continue;
   if(!adjacency.has(e.fromNode))adjacency.set(e.fromNode,(graph.adjacency.get(e.fromNode)??[]).slice());
   const list=adjacency.get(e.fromNode),i=list.indexOf(e);if(i>=0)list.splice(i,1);
   const forward=e.fromNode<e.toNode,ordered=c.map(x=>({id:x.id,t:forward?x.t:1-x.t})).sort((x,y)=>x.t-y.t);
   const rows=[{id:e.fromNode,t:0},...ordered,{id:e.toNode,t:1}];
   for(let j=1;j<rows.length;j++){
    const u=rows[j-1],v=rows[j],length=(v.t-u.t)*e.length;
    if(length<=0)continue;
    if(!adjacency.has(u.id))adjacency.set(u.id,[]);
    adjacency.get(u.id).push({...e,fromNode:u.id,toNode:v.id,length});
   }
  }
  return {start:a.kind==='node'?a.node:'virtual-a',end:b.kind==='node'?b.node:'virtual-b',out:id=>adjacency.get(id)??graph.adjacency.get(id)??[]};
 }
 return {project,overlay};
}
