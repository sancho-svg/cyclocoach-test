// R13D: display-only road layer. No permission or surface inferred from appearance.
import {inspectPackage,readPublicMap} from '../banc-r12r-audit/map-cache.mjs';
const CELL=250,key=(x,y)=>x+':'+y,classes=new Set(['residential','tertiary','secondary','primary','unclassified','living_street','service','cycleway']);
export function prepareRoadLayer(elements,xy){
 if(elements===null)return null;
 const stats=inspectPackage(elements);
 if(stats.missingNodeReferences||!stats.wayNodeReferences)throw Error('invalid-map');
 const nodes=new Map(elements.filter(x=>x.type==='node').map(x=>[x.id,xy(x)])),edges=[],grid=new Map();
 let entries=0;
 for(const w of elements)if(w.type==='way'&&classes.has(w.tags?.highway)){
  for(let i=1;i<w.nodes.length;i++){
   const a=nodes.get(w.nodes[i-1]),b=nodes.get(w.nodes[i]);
   if(!a||!b||![a.x,a.y,b.x,b.y].every(Number.isFinite))throw Error('invalid-map');
   if(a.x===b.x&&a.y===b.y)continue;
   if(edges.length>=100000)throw Error('map-limit');
   const x0=Math.floor(Math.min(a.x,b.x)/CELL),x1=Math.floor(Math.max(a.x,b.x)/CELL),y0=Math.floor(Math.min(a.y,b.y)/CELL),y1=Math.floor(Math.max(a.y,b.y)/CELL);
   if((x1-x0+1)*(y1-y0+1)>1000000-entries)throw Error('map-limit');
   const id=edges.length;edges.push({a,b});
   for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){entries++;const k=key(x,y);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(id)}
  }
 }
 if(!edges.length)throw Error('empty-map');
 return {edgeCount:edges.length,query(p,radius){
  if(!Number.isFinite(radius)||radius<=0||radius>20000)return null;
  const ids=new Set();
  for(let x=Math.floor((p.x-radius)/CELL);x<=Math.floor((p.x+radius)/CELL);x++)for(let y=Math.floor((p.y-radius)/CELL);y<=Math.floor((p.y+radius)/CELL);y++)for(const id of grid.get(key(x,y))??[]){ids.add(id);if(ids.size>20000)return null}
  return [...ids].sort((a,b)=>a-b).map(i=>edges[i]).filter(({a,b})=>Math.min(a.x,b.x)<=p.x+radius&&Math.max(a.x,b.x)>=p.x-radius&&Math.min(a.y,b.y)<=p.y+radius&&Math.max(a.y,b.y)>=p.y-radius);
 }};
}
export async function readAvailableMap(storage,keys,read=readPublicMap){
 const options=[['expanded',keys.expanded],['asphalt-only',keys.asphalt]];
 const attempts=[];
 for(const [kind,key] of options){try{const r=await read(storage,key);attempts.push({kind,status:r.status});if(r.status==='ready')return {kind,elements:r.elements,attempts}}catch{attempts.push({kind,status:'unavailable'})}}
 return {kind:'none',elements:null,attempts};
}
