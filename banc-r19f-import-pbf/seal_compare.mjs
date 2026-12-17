// Canonical sealing and exact graph equivalence via R19E; no network.
import {readFile,readdir,stat,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {sealPack,verifyPack,buildCandidateGraph,Catalog,DEFAULT_MAX_PACK_BYTES} from '../banc-r19e-cartes-multizones/package.mjs';
const [bodiesDir,referenceFile,out]=process.argv.slice(2);
if(!bodiesDir||!referenceFile||!out)throw Error('missing-arguments');
const edgeKey=e=>[e.wayId,e.from,e.to,e.qualification,e.elevationGain].join(':');
const keys=g=>g.edges.map(edgeKey).sort();
function summary(g){
 const active=new Set(),adj=new Map(),ways=new Set();
 const join=(x,y)=>{if(!adj.has(x))adj.set(x,new Set());adj.get(x).add(y);};
 for(const e of g.edges){active.add(e.from);active.add(e.to);ways.add(e.wayId);join(e.from,e.to);join(e.to,e.from);}
 const seen=new Set(),sizes=[];
 for(const a of active){if(seen.has(a))continue;const q=[a];seen.add(a);for(let i=0;i<q.length;i++)for(const b of adj.get(q[i])??[])if(!seen.has(b)){seen.add(b);q.push(b);}sizes.push(q.length);}
 return {directedEdges:g.edges.length,activeNodes:active.size,retainedWays:ways.size,weakComponents:sizes.length,largestWeak:Math.max(0,...sizes),knownElevationEdges:g.edges.filter(e=>e.elevationGain!==null).length,routingAuthorized:g.routingAuthorized,routeGuidanceActive:g.routeGuidanceActive};
}
async function loadBody(p){assert.ok((await stat(p)).size<=DEFAULT_MAX_PACK_BYTES,'body-size-limit');return JSON.parse(await readFile(p,'utf8'));}
const files=(await readdir(bodiesDir)).filter(x=>/^zone-[a-f0-9]{32}\.body\.json$/.test(x)).sort();assert.ok(files.length>0&&files.length<=64);
const ref=await loadBody(referenceFile);
const reference=buildCandidateGraph([ref]);
const C=new Catalog({maxTotalBytes:64*1024*1024,maxLoadBytes:32*1024*1024});
const entries=[],singleArcs=new Set(),tileStats=[];
for(const name of files){
 const body=await loadBody(resolve(bodiesDir,name)),raw=await sealPack(body),v=await verifyPack(raw);
 const meta=await C.install(raw),path=body.id+'.ccmap.json';
 assert.deepEqual(meta,v.meta);
 await writeFile(resolve(out,path),raw,{flag:'wx'});
 entries.push({...meta,path});
 const lease=await C.acquire([body.id]);
 try{for(const k of keys(lease.graph))singleArcs.add(k);tileStats.push({id:body.id,...summary(lease.graph)});}
 finally{lease.release();}
}
const lease=await C.acquire(entries.map(x=>x.id));
try{
 const merged=lease.graph,mergedKeys=keys(merged);
 assert.deepEqual(mergedKeys,keys(reference),'split-graph-diverges-from-unsplit');
 const mergedSet=new Set(mergedKeys);for(const k of singleArcs)assert.ok(mergedSet.has(k),'single-zone-edge-outside-merged-graph');
 const result={schema:'R19F-pack-import-audit-v1',profile:ref.profile,exactDirectedEdgeParity:true,reference:summary(reference),merged:summary(merged),
  uniqueSingleTileArcs:singleArcs.size,arcsRestoredByMultiZone:mergedKeys.length-singleArcs.size,
  packages:entries.length,encodedBytes:entries.reduce((s,x)=>s+x.bytes,0),tileStats,routeGuidanceActive:false,routingAuthorized:false,networkCompletenessProven:false};
 await writeFile(resolve(out,'manifest.json'),JSON.stringify({schema:'cyclocoach-map-catalog-v1',dataset:ref.dataset,snapshot:ref.snapshot,profile:ref.profile,selectionExhaustivenessProven:false,entries},null,2),{flag:'wx'});
 await writeFile(resolve(out,'audit.json'),JSON.stringify(result,null,2),{flag:'wx'});
}finally{lease.release();}
