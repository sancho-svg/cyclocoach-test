// R17G — technical eligibility inventory, no sporting selection or prescription.
// One visit per original in the inventory phase; keep no coordinates or raw data in results.
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {hash,verify} from '../banc-r8f2-stockage/storage.mjs';
import {directory,extract} from '../banc-r8b-sources/zip.mjs';
import {sourceIndex} from '../banc-r8g-lecture/reader.mjs';
import {auditSettings} from '../banc-r8e-parametres/settings.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {inspectSparseGhost} from './probe.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,snapshot} from '../banc-r9k-storage/store.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function decode(s){ck(typeof s==='string'&&s.length>=28&&s.length<=32*1024*1024&&s.length%2===0&&/^[0-9a-f]+$/.test(s),'invalid-hex');return Uint8Array.from({length:s.length/2},(_,i)=>parseInt(s.slice(i*2,i*2+2),16))}
export async function inspectTechnicalInventory(seed,files,{active=()=>true,progress=()=>{},inflate}={}){
 ck(active(),'interrupted');
 const catalog=await buildCatalog(seed,files,{active}),manifest=catalog.manifest,sources=sourceIndex(manifest);
 const read={primary:0,alternate:0,cyclocoach:0,coros:0},reasons={};let road=0,eligible=0,strict=0;const pauseTiers={1:0,2:0,3:0,excluded:0},pauseReasons={};let fractionalDeclared=0,boundedEndpoints=0;const gpsFindings={missingCoordinate:0,invalidCoordinate:0,missingTime:0,nonIncreasingTime:0,leadingMissing:0,trailingMissing:0,interiorMissing:0,shortGpsGap:0,longGpsGap:0};
 async function visit(bytes,source,declaredId){
  ck(active()&&bytes.length>=14&&bytes.length<=16*1024*1024,'invalid-original');
  const id=await hash(bytes);ck(active()&&(declaredId===undefined||id===declaredId),'hash-divergent');
  const entry=sources[source].get(id);ck(entry,'unknown-or-duplicate-original');sources[source].delete(id);read[source]++;read[entry.role]++;
  if(entry.role==='primary'&&entry.kind==='road'){
   road++;
   const raw=bytes.slice().buffer,messages=readFIT(raw),elapsed=messages.find(x=>x.global===18)?.fields[7];
   if(Number.isSafeInteger(elapsed)&&elapsed%1000!==0)fractionalDeclared++;
   const r=await inspectSparseGhost({raw,expectedHash:id,active});
   for(const k of Object.keys(gpsFindings))if(r.diagnostics[k]>0)gpsFindings[k]++;
   if(r.observedReplayCandidate===true){eligible++;if(r.trace.timerStrict)strict++;if(!r.trace.boundaryExact)boundedEndpoints++;const p=r.pauseEvidence;pauseTiers[p.tier??'excluded']++;if(p.tier===null)pauseReasons[p.reason]=(pauseReasons[p.reason]??0)+1}
   else reasons[r.reason]=(reasons[r.reason]??0)+1;
  }
  progress(read.primary+read.alternate,manifest.plan.originalFilesRepresented);ck(active(),'interrupted');
 }
 let doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await seed.json.arrayBuffer()));
 ck(doc?.format==='CycloCoach'&&doc.version===1&&Array.isArray(doc.rides)&&Array.isArray(doc.settings)&&doc.rides.length===manifest.plan.legacyFiles&&same(auditSettings(doc.settings),manifest.settingsAudit),'archive-divergent');
 for(const r of doc.rides)await visit(decode(r.fit),'cyclocoach',r.id);doc=null;
 const z=await seed.zip.arrayBuffer();
 for(const e of directory(z)){ck(active(),'interrupted');const b=await extract(z,e,{active,inflate});if(!e.directory&&/\.fit$/i.test(e.name))await visit(b,'coros')}
 for(let i=0;i<files.length;i++){ck(active(),'interrupted');await visit(new Uint8Array(await files[i].arrayBuffer()),'coros',catalog.rows[i].id)}
 ck(sources.cyclocoach.size===0&&sources.coros.size===0&&read.primary===manifest.activities.length&&read.alternate===manifest.plan.paired&&read.primary+read.alternate===manifest.plan.originalFilesRepresented&&road===manifest.plan.typeCounts.road&&eligible+Object.values(reasons).reduce((a,b)=>a+b,0)===road,'inventory-divergent');
 ck(active()&&Object.values(pauseTiers).reduce((a,b)=>a+b,0)===eligible&&Object.values(pauseReasons).reduce((a,b)=>a+b,0)===pauseTiers.excluded,'pause-inventory-divergent');
 return {schema:'R17M-technical-inventory-v1',read,road,eligible,strict,reasons,fractionalDeclared,boundedEndpoints,gpsFindings,pauseTiers,pauseReasons,catalogSource:catalog.source,privateIndependentHashes:catalog.rows.map(r=>r.id),archiveIntegrityVerified:true,originalsPreserved:true,activePrescription:false,routeFeasibilityVerified:false,weatherQualified:false,realExecutionAuthorized:false};
}
async function live(){
 const seed=await readSeed(),db=await openDB();try{
  const s=await snapshot(db),base=sourceIdentity(seed);
  ck(s.head?.schema==='R9K-head-v1'&&s.files.length>0&&s.head.count===s.files.length&&same(s.head.base,base),'collection-divergent');
  return {seed,s,stamp:{head:s.head,base:[...base],sizes:[seed.json.size,seed.zip.size,seed.index.length,...s.files.map(f=>f.size)]}};
 }finally{db.close()}
}
export async function inspectLocalInventory({explicit=false,active=()=>true,progress=()=>{}}={}){
 ck(explicit===true&&typeof navigator!=='undefined'&&!navigator.onLine&&active(),'explicit-offline-required');
 const day=localDay(Date.now()),guard=()=>active()&&!navigator.onLine&&localDay(Date.now())===day;
 const a=await live(),r=await inspectTechnicalInventory(a.seed,a.s.files,{active:guard,progress}),b=await live();
 ck(guard()&&same(a.stamp,b.stamp)&&same(r.catalogSource,a.s.head.catalog),'collection-changed');
 await verify(b.seed,{active:guard});
 for(let i=0;i<b.s.files.length;i++){ck(guard()&&await hash(await b.s.files[i].arrayBuffer())===r.privateIndependentHashes[i],'original-changed')}
 ck(guard(),'interrupted');const {privateIndependentHashes,...result}=r;return {...result,localHistoryRead:true,originalFingerprintsRechecked:true};
}
export function publicSummary(r){return {schema:r.schema,status:'read-success',activities:r.read.primary,roadActivities:r.road,eligibleObservedReplay:r.eligible,fractionalDeclared:r.fractionalDeclared,boundedEndpoints:r.boundedEndpoints,gpsFindings:r.gpsFindings,fullSessionReplayProven:false,strictTimerAmongEligible:r.strict,rejectionReasons:r.reasons,pauseTiers:r.pauseTiers,pauseRejectionReasons:r.pauseReasons,originalFingerprintsRechecked:r.originalFingerprintsRechecked===true,archiveIntegrityVerified:r.archiveIntegrityVerified,localHistoryRead:r.localHistoryRead===true,originalsPreserved:true,activePrescription:false,routeFeasibilityVerified:false,weatherQualified:false,privateValuesExported:false,realExecutionAuthorized:false}}
