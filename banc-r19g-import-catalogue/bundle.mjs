// Validation privée d'un lot R19F. Lecture locale uniquement, aucune autorisation de guidage.
import {directory,extract} from '../banc-r8b-sources/zip.mjs';
import {verifyPack,buildCandidateGraph,validBox,DEFAULT_MAX_PACK_BYTES} from '../banc-r19e-cartes-multizones/package.mjs';
import {PROFILE} from '../banc-r19e-cartes-multizones/policy.mjs';
const ok=(x,m)=>{if(!x)throw Error(m);};
const hex=/^[a-f0-9]{64}$/;
const idOK=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$/.test(x);
const text=new TextDecoder('utf-8',{fatal:true});
const manifestName='paquets/manifest.json',sumName='SHA256SUMS.txt';
const ancillary=new Set(['README.md','paquets/audit.json','audit-initial-quatre-paquets.json']);
const metaKeys=['id','dataset','snapshot','source','bbox','profile','sha256','bytes','elementCount','elevationCount'];
const own=(o,k)=>Object.hasOwn(o,k);
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const hasExactly=(o,keys)=>plain(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
export const DEFAULT_MAX_BUNDLE=32*1024*1024;
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const sameMeta=(a,b)=>metaKeys.every(k=>JSON.stringify(a[k])===JSON.stringify(b[k]));
export function abortCheck(signal){if(signal?.aborted)throw Error('import-cancelled');}
function manifestCheck(m){
 ok(hasExactly(m,['schema','dataset','snapshot','profile','selectionExhaustivenessProven','entries']),'invalid-manifest');
 ok(m.schema==='cyclocoach-map-catalog-v1'&&m.profile===PROFILE&&m.selectionExhaustivenessProven===false,'incompatible-manifest');
 ok(idOK(m.dataset)&&typeof m.snapshot==='string'&&Array.isArray(m.entries)&&m.entries.length>0&&m.entries.length<=64,'invalid-manifest-entries');
 const ids=new Set(),paths=new Set();
 for(const e of m.entries){
  ok(hasExactly(e,[...metaKeys,'path'])&&idOK(e.id)&&e.path===e.id+'.ccmap.json'&&e.dataset===m.dataset&&e.snapshot===m.snapshot&&e.profile===m.profile&&validBox(e.bbox)&&typeof e.sha256==='string'&&hex.test(e.sha256)&&Number.isSafeInteger(e.bytes)&&e.bytes>0&&Number.isSafeInteger(e.elementCount)&&e.elementCount>0&&Number.isSafeInteger(e.elevationCount)&&e.elevationCount>=0&&typeof e.source==='string'&&e.source.trim(),'invalid-manifest-entry');
  ok(!ids.has(e.id)&&!paths.has(e.path),'duplicate-manifest-entry');ids.add(e.id);paths.add(e.path);
 }
 return m;
}
export async function inspectBundle(raw,{maxPackBytes=DEFAULT_MAX_PACK_BYTES,maxBundleBytes=DEFAULT_MAX_BUNDLE,maxArchiveBytes=DEFAULT_MAX_BUNDLE,signal,onProgress=()=>{}}={}){
 for(const x of [maxPackBytes,maxBundleBytes,maxArchiveBytes])ok(Number.isSafeInteger(x)&&x>0,'invalid-budget');
 abortCheck(signal);ok(raw instanceof ArrayBuffer&&raw.byteLength<=maxArchiveBytes,'archive-budget');
 // Copy before asynchronous work; caller mutation cannot change verified bytes.
 raw=raw.slice(0);
 const rows=directory(raw);
 ok(rows.length<=70&&rows.every(r=>!r.directory),'invalid-archive-entries');
 ok(rows.reduce((s,r)=>s+r.length,0)<=maxBundleBytes,'bundle-budget');
 const index=new Map(rows.map(r=>[r.name,r]));
 const get=async name=>{const r=index.get(name);ok(r,'missing-archive-entry: '+name);abortCheck(signal);try{return await extract(raw,r,{active:()=>!signal?.aborted});}catch(e){abortCheck(signal);throw e;}};
 ok(index.has(manifestName)&&index.has(sumName)&&index.get(sumName).length<=256*1024&&index.get(manifestName).length<=256*1024,'missing-manifest-or-checksums');
 const sumsText=text.decode(await get(sumName)),lines=sumsText.split(/\r?\n/).filter(Boolean),sums=new Map();
 for(const line of lines){const match=/^([a-f0-9]{64})  ([^\r\n]+)$/.exec(line);ok(match&&match[2]!==sumName&&!sums.has(match[2])&&index.has(match[2]),'invalid-checksum-list');sums.set(match[2],match[1]);}
 ok(sums.size===rows.length-1,'incomplete-checksum-list');
 const readChecked=async name=>{const data=await get(name);ok(await hash(data)===sums.get(name),'entry-digest-mismatch: '+name);abortCheck(signal);return data;};
 const m=manifestCheck(JSON.parse(text.decode(await readChecked(manifestName))));
 const paths=new Set(m.entries.map(e=>'paquets/'+e.path));
 for(const name of index.keys())ok(name===sumName||name===manifestName||paths.has(name)||ancillary.has(name),'unexpected-archive-entry: '+name);
 for(const name of index.keys())if(ancillary.has(name))await readChecked(name);
 ok(m.entries.reduce((s,e)=>s+e.bytes,0)<=maxBundleBytes,'bundle-payload-budget');
 const records=[],bodies=[];
 for(const e of m.entries){
  abortCheck(signal);const name='paquets/'+e.path,r=index.get(name);
  ok(r&&r.length===e.bytes&&r.length<=maxPackBytes,'pack-length-mismatch');
  const rawText=text.decode(await readChecked(name)),v=await verifyPack(rawText,{maxBytes:maxPackBytes});
  ok(sameMeta(v.meta,e),'manifest-pack-mismatch');
  records.push({meta:v.meta,raw:rawText});bodies.push(v.body);
  onProgress({phase:'verification',done:records.length,total:m.entries.length});
 }
 abortCheck(signal);
 const graph=buildCandidateGraph(bodies); // reject contradictory same-ID data or source snapshots
 const active=new Set(),ways=new Set();for(const e of graph.edges){active.add(e.from);active.add(e.to);ways.add(e.wayId);}
 const summary={profile:PROFILE,dataset:m.dataset,snapshot:m.snapshot,packages:records.length,encodedBytes:records.reduce((s,r)=>s+r.meta.bytes,0),directedEdges:graph.edges.length,activeNodes:active.size,retainedWays:ways.size,knownElevationEdges:graph.edges.filter(e=>e.elevationGain!==null).length,sourceIntegrityVerified:true,sourceAuthenticityProven:false,networkCompletenessProven:false,routeGuidanceActive:false,routingAuthorized:false,networkUsed:false};
 return {records,summary};
}
export function compareMeta(a,b){return sameMeta(a,b);}
