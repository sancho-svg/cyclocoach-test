// R18P: read-only audit of existing primary and already paired alternate originals.
// Independent causes; no new pairing, no reference promotion, no GPS synthesis.
import {hash,verify} from '../banc-r8f2-stockage/storage.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {directory,extract} from '../banc-r8b-sources/zip.mjs';
import {auditSettings} from '../banc-r8e-parametres/settings.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
import {inspectGpsRecords} from '../banc-r17m-fantome-gps-lacunes/probe.mjs';
import {reviewObservedRoute} from '../banc-r17v-fantome-bornes-observees/review.mjs';
import {inspectStopIntervals} from '../banc-r17t-fantome-intervalles-arrets/intervals.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,snapshot} from '../banc-r9k-storage/store.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),int=Number.isSafeInteger,finite=Number.isFinite;
const gps=r=>finite(r.lat)&&finite(r.lon)&&Math.abs(r.lat)<=90&&Math.abs(r.lon)<=180&&!(r.lat===0&&r.lon===0)&&int(r.time);
const bands=['exact','upTo1s','upTo5s','upTo15s','over15s','unknown'];
const band=x=>!finite(x)?'unknown':x===0?'exact':Math.abs(x)<=1000?'upTo1s':Math.abs(x)<=5000?'upTo5s':Math.abs(x)<=15000?'upTo15s':'over15s';
const side=x=>!finite(x)?'unknown':x===0?'exact':x<0?'before':'after';
const add=(m,k)=>{m[k]=(m[k]??0)+1};
export function classifyRoad(messages,{active=()=>true}={}){
 ck(active()&&classifyActivity(messages).type==='road','road-type-divergent');
 const rows=records(messages),sessions=messages.filter(m=>m.global===18);
 ck(rows.length>0&&rows.length<=200000,'road-record-count');
 const s=sessions.length===1?sessions[0].fields:null;
 let first=-1,last=-1,fixes=0;
 for(let i=0;i<rows.length;i++){if(i%1024===0)ck(active(),'interrupted');if(gps(rows[i])){if(first<0)first=i;last=i;fixes++}}
 const clockKnown=int(s?.[2])&&int(s?.[7])&&s[7]>=1000&&s[7]<=86400000;
 const a=first<0?null:rows[first],b=last<0?null:rows[last],start=clockKnown&&a?(a.time-s[2])*1000:null,end=clockKnown&&b?(b.time-s[2])*1000-s[7]:null;
 const fractional=clockKnown&&s[7]%1000!==0;
 const legacy=inspectGpsRecords(messages,{active}),section=reviewObservedRoute(messages,{active}),stops=inspectStopIntervals(messages,{active});
 const gapless=section.status==='observed-section-candidate'&&section.trace.gaps.length===0;
 // Exact timestamps alone do not prove continuous GPS or no hidden pause.
 return {clockKnown,fractional,startBand:band(start),endBand:band(end),startSide:side(start),endSide:side(end),
  fractionalEndWithin1s:fractional&&finite(end)&&Math.abs(end)<=1000,
  bothWithin1s:finite(start)&&finite(end)&&Math.abs(start)<=1000&&Math.abs(end)<=1000,
  bothWithin5s:finite(start)&&finite(end)&&Math.abs(start)<=5000&&Math.abs(end)<=5000,
  exactBounds:finite(start)&&finite(end)&&start===0&&end===0&&first===0&&last===rows.length-1,
  insufficientGps:fixes<2,leadingMissing:first>0,trailingMissing:last>=0&&last<rows.length-1,
  interiorMissing:first>=0&&last-first+1>fixes,
  shortGap:legacy.diagnostics.shortGpsGap>0,longGap:legacy.diagnostics.longGpsGap>0,
  legacyCandidate:legacy.observedReplayCandidate===true,legacyReason:legacy.reason,
  sectionCandidate:section.status==='observed-section-candidate',gaplessSection:gapless,sectionReason:section.reason,
  stopStatus:stops.status,stopReason:stops.reason??'none',motionUncertain:stops.motionUncertain!==false,
  // This is a diagnostic only, never an assertion of certified replay.
  referenceApproved:false};
}
const flags=['clockKnown','fractional','fractionalEndWithin1s','bothWithin1s','bothWithin5s','exactBounds','insufficientGps','leadingMissing','trailingMissing','interiorMissing','shortGap','longGap','legacyCandidate','sectionCandidate','gaplessSection','motionUncertain'];
function empty(){return {total:0,...Object.fromEntries(flags.map(k=>[k,0])),startBand:Object.fromEntries(bands.map(k=>[k,0])),endBand:Object.fromEntries(bands.map(k=>[k,0])),startSide:{before:0,exact:0,after:0,unknown:0},endSide:{before:0,exact:0,after:0,unknown:0},legacyReasons:{},sectionReasons:{},stopStatuses:{},stopReasons:{}}}
function accumulate(t,q){t.total++;for(const k of flags)if(q[k]===true)t[k]++;add(t.startBand,q.startBand);add(t.endBand,q.endBand);add(t.startSide,q.startSide);add(t.endSide,q.endSide);add(t.legacyReasons,q.legacyReason);add(t.sectionReasons,q.sectionReason);add(t.stopStatuses,q.stopStatus);add(t.stopReasons,q.stopReason)}
function comparison(p,a,field){return p[field]?(a[field]?'both':'primaryOnly'):(a[field]?'alternateOnly':'neither')}
export function comparePairedRoad(p,a){
 ck(p&&a,'missing-pair');return {legacy:comparison(p,a,'legacyCandidate'),section:comparison(p,a,'gaplessSection'),endpoint:comparison(p,a,'bothWithin1s'),alternateFewerLongGaps:p.longGap===true&&a.longGap===false,alternateFewerInteriorGaps:p.interiorMissing===true&&a.interiorMissing===false};
}
const emptyPair=()=>({both:0,primaryOnly:0,alternateOnly:0,neither:0});
function decode(s){ck(typeof s==='string'&&s.length>=28&&s.length<=32*1024*1024&&s.length%2===0&&/^[0-9a-f]+$/.test(s),'invalid-hex');const b=new Uint8Array(s.length/2);for(let i=0;i<b.length;i++)b[i]=parseInt(s.slice(i*2,i*2+2),16);return b}
export async function inspectCollectionSources(seed,files,{active=()=>true,phase=()=>{},inflate}={}){
 ck(active()&&Array.isArray(files),'invalid-input');phase('catalogue');
 const catalog=await buildCatalog(seed,files,{active,progress:(i,n)=>phase('catalogue',i,n)}),manifest=catalog.manifest;
 const bySource={cyclocoach:new Map(),coros:new Map()},privateRoad=[];
 for(const a of manifest.activities){
  const road=a.kind==='road'?{proof:a.proof,primary:null,alternate:null,hasAlternate:a.alternate!==null}:null;if(road)privateRoad.push(road);
  for(const [role,r] of [['primary',a.primary],['alternate',a.alternate]]){if(!r)continue;const map=bySource[r.source];ck(map&&!map.has(r.id),'duplicate-source-entry');map.set(r.id,{kind:a.kind,role,road})}
 }
 const groups={primary:{cyclocoach:empty(),coros:empty()},alternate:{cyclocoach:empty(),coros:empty()}},primaryRoad=empty(),alternateRoad=empty(),read={primary:0,alternate:0,cyclocoach:0,coros:0};
 async function visit(bytes,source,declaredId){
  ck(active()&&bytes.length>=14&&bytes.length<=16*1024*1024,'original-invalid');
  const raw=bytes.slice().buffer;checkEnvelope(raw);
  const id=await hash(raw);ck(active()&&(declaredId===undefined||id===declaredId),'hash-divergent');
  const map=bySource[source],e=map.get(id);ck(e,'unknown-or-duplicate-original');map.delete(id);read[source]++;read[e.role]++;
  if(e.road){
   const q=classifyRoad(readFIT(raw),{active});ck(e.road[e.role]===null,'role-duplicated');e.road[e.role]=q;
   accumulate(groups[e.role][source],q);accumulate(e.role==='primary'?primaryRoad:alternateRoad,q);
  }
  phase('originaux',read.primary+read.alternate,manifest.plan.originalFilesRepresented);ck(active(),'interrupted');
 }
 phase('archives');
 let doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await seed.json.arrayBuffer()));
 ck(doc?.format==='CycloCoach'&&doc.version===1&&Array.isArray(doc.rides)&&Array.isArray(doc.settings)&&doc.rides.length===manifest.plan.legacyFiles&&same(auditSettings(doc.settings),manifest.settingsAudit),'archive-divergent');
 for(const r of doc.rides)await visit(decode(r.fit),'cyclocoach',r.id);doc=null;
 const z=await seed.zip.arrayBuffer();for(const e of directory(z)){ck(active(),'interrupted');const b=await extract(z,e,{active,inflate});if(!e.directory&&/\.fit$/i.test(e.name))await visit(b,'coros')}
 for(let i=0;i<files.length;i++){ck(active(),'interrupted');await visit(new Uint8Array(await files[i].arrayBuffer()),'coros',catalog.rows[i].id)}
 ck(bySource.cyclocoach.size===0&&bySource.coros.size===0&&read.primary===manifest.activities.length&&read.alternate===manifest.plan.paired&&read.primary+read.alternate===manifest.plan.originalFilesRepresented,'inventory-divergent');
 ck(read.cyclocoach===manifest.plan.legacyFiles&&read.coros===manifest.plan.corosFiles&&primaryRoad.total===manifest.plan.typeCounts.road,'source-count-divergent');
 phase('paires');
 const pairs={roadPaired:0,proofs:{},legacy:emptyPair(),section:emptyPair(),endpoint:emptyPair(),alternateFewerLongGaps:0,alternateFewerInteriorGaps:0};
 for(const a of privateRoad){ck(active()&&a.primary&&a.hasAlternate===Boolean(a.alternate),'road-pair-incomplete');if(!a.hasAlternate)continue;pairs.roadPaired++;add(pairs.proofs,a.proof);
  const q=comparePairedRoad(a.primary,a.alternate);for(const k of ['legacy','section','endpoint'])add(pairs[k],q[k]);
  if(q.alternateFewerLongGaps)pairs.alternateFewerLongGaps++;if(q.alternateFewerInteriorGaps)pairs.alternateFewerInteriorGaps++;
 }
 ck(pairs.roadPaired===alternateRoad.total&&privateRoad.length===primaryRoad.total,'pair-count-divergent');
 return {public:{schema:'R18P-source-audit-v1',status:'read-success',activities:read.primary,roadActivities:primaryRoad.total,originals:read.primary+read.alternate,read,primaryRoad,alternateRoad,groups,pairs,precisionBandConditional:true,noPhysicalAbsenceProven:true,alternateAutomaticallyPromoted:false,routeIdentityProven:false,referenceApproved:false,fullSessionReplayProven:false,activePrescription:false,privateValuesExported:false,originalsPreserved:true},catalogSource:catalog.source,fingerprints:catalog.rows.map(r=>r.id)};
}
async function readLocal(){const seed=await readSeed(),db=await openDB();try{return {seed,s:await snapshot(db)}}finally{db.close()}}
function checkHead(seed,s){ck(s.head?.schema==='R9K-head-v1'&&s.files.length>0&&s.head.count===s.files.length&&same(s.head.base,sourceIdentity(seed)),'collection-divergent')}
export async function runStoredAudit({active=()=>true,phase=()=>{}}={}){
 ck(typeof navigator!=='undefined'&&!navigator.onLine&&active(),'offline-required');
 const day=localDay(Date.now()),guard=()=>active()&&!navigator.onLine&&localDay(Date.now())===day;
 phase('ouverture');const first=await readLocal();checkHead(first.seed,first.s);ck(guard(),'interrupted');
 const r=await inspectCollectionSources(first.seed,first.s.files,{active:guard,phase});
 ck(guard()&&same(r.catalogSource,first.s.head.catalog),'catalog-divergent');
 phase('relecture');const last=await readLocal();checkHead(last.seed,last.s);ck(same(first.s.head,last.s.head),'collection-changed');
 phase('archives-finales');await verify(last.seed,{active:guard});
 ck(same(sourceIdentity(first.seed),sourceIdentity(last.seed))&&last.s.files.length===r.fingerprints.length,'archive-changed');
 for(let i=0;i<last.s.files.length;i++){ck(guard()&&await hash(await last.s.files[i].arrayBuffer())===r.fingerprints[i],'changed-original');phase('originaux-finaux',i+1,last.s.files.length)}
 ck(guard(),'interrupted');
 return {...r.public,archiveIntegrityVerified:true,originalFingerprintsRechecked:true,localHistoryRead:true,networkAtEnd:false};
}
