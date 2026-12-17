// Paquets de graphe candidats locaux. Aucune acquisition réseau.
import {PROFILE,qualify,nodeSafe} from './policy.mjs';
const enc=new TextEncoder();
const isObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const ok=(test,msg)=>{if(!test)throw Error(msg);};
const idOK=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$/.test(x);
const intID=x=>Number.isSafeInteger(x)&&x>0;
const coord=(lat,lon)=>Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;
export const validBox=b=>Array.isArray(b)&&b.length===4&&coord(b[0],b[1])&&coord(b[2],b[3])&&b[0]<b[2]&&b[1]<b[3];
const inside=(b,p)=>p.lat>=b[0]&&p.lat<=b[2]&&p.lon>=b[1]&&p.lon<=b[3];
const intersect=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
const tagsOK=t=>isObj(t)&&Object.entries(t).every(([k,v])=>k.length>0&&k.length<=256&&typeof v==='string'&&v.length<=4096);
const keys=(x,allowed,required=allowed)=>isObj(x)&&Object.keys(x).every(k=>allowed.includes(k))&&required.every(k=>Object.hasOwn(x,k));
const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':isObj(x)?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
const bytes=s=>enc.encode(s).length;
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
const copy=x=>JSON.parse(JSON.stringify(x));
export const SCHEMA='cyclocoach-map-pack-v1';
export const DEFAULT_MAX_PACK_BYTES=16*1024*1024;
function validateContent(body){
 ok(keys(body,['schema','profile','id','dataset','snapshot','source','bbox','elements','elevations']),'invalid-pack-structure');
 ok(body.schema===SCHEMA&&body.profile===PROFILE,'obsolete-profile');
 ok(idOK(body.id)&&idOK(body.dataset)&&typeof body.snapshot==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(body.snapshot)&&Number.isFinite(Date.parse(body.snapshot))&&new Date(body.snapshot).toISOString()===body.snapshot.replace('Z','.000Z'),'invalid-source-version');
 ok(typeof body.source==='string'&&body.source.trim().length>0&&body.source.length<500,'missing-provenance');
 ok(validBox(body.bbox)&&Array.isArray(body.elements)&&body.elements.length>0&&Array.isArray(body.elevations),'invalid-zone-payload');
 const ids=new Set(),nodes=new Set();
 for(const x of body.elements){
  ok(isObj(x)&&intID(x.id)&&tagsOK(x.tags),'invalid-element');
  const key=x.type+':'+x.id;ok(!ids.has(key),'duplicate-in-pack');ids.add(key);
  if(x.type==='node'){ok(keys(x,['type','id','lat','lon','tags'])&&coord(x.lat,x.lon),'invalid-node');nodes.add(x.id);}
  else if(x.type==='way')ok(keys(x,['type','id','nodes','tags'])&&Array.isArray(x.nodes)&&x.nodes.length>=2&&x.nodes.every(intID),'invalid-way');
  else if(x.type==='relation')ok(keys(x,['type','id','members','tags'])&&Array.isArray(x.members)&&x.members.every(m=>keys(m,['type','ref','role'])&&['way','node','relation'].includes(m.type)&&intID(m.ref)&&typeof m.role==='string'),'invalid-relation');
  else throw Error('unsupported-element');
 }
 const heights=new Set();
 for(const x of body.elevations){ok(Array.isArray(x)&&x.length===2&&nodes.has(x[0])&&Number.isFinite(x[1])&&x[1]>=-1000&&x[1]<=10000&&!heights.has(x[0]),'invalid-elevation');heights.add(x[0]);}
 return body;
}
export async function sealPack(body){validateContent(body);return canonical({body,sha256:await digest(canonical(body))});}
export async function verifyPack(raw,{maxBytes=DEFAULT_MAX_PACK_BYTES}={}){
 ok(typeof raw==='string'&&Number.isSafeInteger(maxBytes)&&maxBytes>0&&raw.length<=maxBytes,'pack-size-limit');
 const size=bytes(raw);ok(size<=maxBytes,'pack-size-limit');
 const p=JSON.parse(raw);
 ok(keys(p,['body','sha256'])&&typeof p.sha256==='string'&&/^[a-f0-9]{64}$/.test(p.sha256),'invalid-pack-envelope');
 validateContent(p.body);
 ok(await digest(canonical(p.body))===p.sha256,'digest-mismatch');
 const {id,dataset,snapshot,source,bbox,profile,elements,elevations}=p.body;
 return {body:p.body,meta:{id,dataset,snapshot,source,bbox,profile,sha256:p.sha256,bytes:size,elementCount:elements.length,elevationCount:elevations.length}};
}
// Segment clipping: exact union coverage of the complete segment, not just its endpoints.
export function segmentCovered(a,b,boxes){
 const intervals=[];
 for(const rect of boxes){
  let lo=0,hi=1,good=true;
  for(const [x,y,min,max] of [[a.lat,b.lat,rect[0],rect[2]],[a.lon,b.lon,rect[1],rect[3]]]){
   const d=y-x;if(d===0){if(x<min||x>max){good=false;break;}continue;}
   const u=(min-x)/d,v=(max-x)/d;lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));if(lo>hi){good=false;break;}
  }
  if(good&&lo<=hi)intervals.push([lo,hi]);
 }
 intervals.sort((x,y)=>x[0]-y[0]);let end=0;
 for(const [lo,hi] of intervals){if(lo>end)return false;end=Math.max(end,hi);if(end>=1)return true;}return false;
}
const mergeExact=(map,key,value)=>{if(map.has(key))ok(canonical(map.get(key))===canonical(value),'same-id-conflicting-data');else map.set(key,value);};
export function buildCandidateGraph(packs){
 ok(Array.isArray(packs)&&packs.length>0,'empty-selection');
 const dataset=packs[0].dataset,snapshot=packs[0].snapshot,source=packs[0].source,boxes=packs.map(p=>p.bbox),all=new Map(),elevations=new Map();
 for(const p of packs){
  validateContent(p);ok(p.dataset===dataset&&p.snapshot===snapshot&&p.source===source,'incompatible-source-snapshots');
  for(const x of p.elements)mergeExact(all,x.type+':'+x.id,x);
  for(const [id,z] of p.elevations)mergeExact(elevations,id,z);
 }
 const nodes=new Map(),ways=[],relations=[];
 for(const x of all.values()){if(x.type==='node')nodes.set(x.id,x);else if(x.type==='way')ways.push(x);else relations.push(x);}
 const restricted=new Set(),nestedRestriction=new Set();
 for(const r of relations)if(r.tags.type?.startsWith('restriction')||Object.keys(r.tags).some(k=>k.startsWith('restriction'))){
  for(const m of r.members){if(m.type==='way')restricted.add(m.ref);else if(m.type==='relation')nestedRestriction.add(m.ref);}
 }
 // Refuse to build a candidate graph if nested restrictions cannot be resolved.
 ok(!nestedRestriction.size,'nested-restriction-unresolved');
 const adjacency=new Map(),edges=[],rejected={};
 const reject=k=>{rejected[k]=(rejected[k]??0)+1;};
 const add=(a,b,w,reason)=>{
  const za=elevations.get(a.id),zb=elevations.get(b.id),edge={from:a.id,to:b.id,wayId:w.id,qualification:reason,elevationGain:za==null||zb==null?null:Math.max(0,zb-za)};
  if(!adjacency.has(a.id))adjacency.set(a.id,[]);adjacency.get(a.id).push(edge);edges.push(edge);
 };
 for(const w of ways){
  // L'exception officielle incertaine n'est jamais promue par un paquet seul.
  const [reason,direction]=qualify(w.tags);if(!direction){reject(reason);continue;}
  if(restricted.has(w.id)){reject('restriction');continue;}
  if(w.nodes.some(id=>!nodes.has(id))){reject('missing-way-node');continue;}
  for(let i=1;i<w.nodes.length;i++){
   const a=nodes.get(w.nodes[i-1]),b=nodes.get(w.nodes[i]);
   if(a.id===b.id||a.lat===b.lat&&a.lon===b.lon){reject('degenerate');continue;}
   if(!nodeSafe(a.tags)||!nodeSafe(b.tags)){reject('node-restriction');continue;}
   if(!segmentCovered(a,b,boxes)){reject('zone-gap');continue;}
   if(direction==='both'||direction==='forward')add(a,b,w,reason);
   if(direction==='both'||direction==='reverse')add(b,a,w,reason);
  }
 }
 return {profile:PROFILE,dataset,snapshot,nodes,edges,adjacency,rejected,boxes,networkCompletenessProven:false,routingAuthorized:false,routeGuidanceActive:false,officialCyclewayProofIntegrated:false};
}
export function reachable(graph,from,to){
 if(!graph.nodes.has(from)||!graph.nodes.has(to))return false;
 const seen=new Set([from]),queue=[from];
 for(let i=0;i<queue.length;i++){const n=queue[i];if(n===to)return true;for(const e of graph.adjacency.get(n)??[])if(!seen.has(e.to)){seen.add(e.to);queue.push(e.to);}}return false;
}
// In-memory catalog: tests bounded working-set, CAS, rollback on failure, leases.
// Persistence adapter and real import of national PBF still pending.
export class Catalog{
 #packs=new Map();#leases=new Map();
 constructor({maxPackBytes=DEFAULT_MAX_PACK_BYTES,maxTotalBytes=64*1024*1024,maxLoadBytes=32*1024*1024}={}){
  for(const v of [maxPackBytes,maxTotalBytes,maxLoadBytes])ok(Number.isSafeInteger(v)&&v>0,'invalid-budget');
  this.maxPackBytes=maxPackBytes;this.maxTotalBytes=maxTotalBytes;this.maxLoadBytes=maxLoadBytes;Object.freeze(this);
 }
 list(){return [...this.#packs.values()].map(({meta})=>copy(meta));}
 get totalBytes(){return this.list().reduce((s,p)=>s+p.bytes,0);}
 find(box){ok(validBox(box),'invalid-zone-query');return this.list().filter(m=>intersect(m.bbox,box));}
 async install(raw,{expectedSha=null}={}){
  const {meta}=await verifyPack(raw,{maxBytes:this.maxPackBytes});
  const old=this.#packs.get(meta.id);ok((old?.meta.sha256??null)===expectedSha,'stale-replacement');
  ok(!this.#leases.has(meta.id),'pack-in-use');
  ok(this.totalBytes-(old?.meta.bytes??0)+meta.bytes<=this.maxTotalBytes,'catalog-quota');
  this.#packs.set(meta.id,{meta,raw});return copy(meta);
 }
 remove(id,{expectedSha}={}){
  const p=this.#packs.get(id);ok(p&&p.meta.sha256===expectedSha,'stale-removal');ok(!this.#leases.has(id),'pack-in-use');this.#packs.delete(id);
 }
 async acquire(ids){
  ok(Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length,'invalid-pack-selection');
  const selected=ids.map(id=>{const p=this.#packs.get(id);ok(p,'missing-pack');return p;});
  ok(selected.reduce((s,p)=>s+p.meta.bytes,0)<=this.maxLoadBytes,'working-set-limit');
  for(const id of ids)this.#leases.set(id,(this.#leases.get(id)??0)+1);
  let released=false;
  const release=()=>{if(released)return;released=true;for(const id of ids){const n=this.#leases.get(id)-1;if(n)this.#leases.set(id,n);else this.#leases.delete(id);}};
  try{const bodies=[];for(const p of selected)bodies.push((await verifyPack(p.raw,{maxBytes:this.maxPackBytes})).body);return {graph:buildCandidateGraph(bodies),release};}
  catch(e){release();throw e;}
 }
}
