// R17P — independent pause and GPS evidence, no sporting selection or prescription.
// One visit per original in the inventory phase; keep no coordinates or raw data in results.
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {hash,verify} from '../banc-r8f2-stockage/storage.mjs';
import {directory,extract} from '../banc-r8b-sources/zip.mjs';
import {sourceIndex} from '../banc-r8g-lecture/reader.mjs';
import {auditSettings} from '../banc-r8e-parametres/settings.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {inspectGpsRecords} from '../banc-r17m-fantome-gps-lacunes/probe.mjs';
import {reviewObservedRoute} from '../banc-r17v-fantome-bornes-observees/review.mjs';
import {inspectStopIntervals} from '../banc-r17t-fantome-intervalles-arrets/intervals.mjs';
import {analyzePauseEvidence} from '../banc-r17n-fantome-preuves-pauses/evidence.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,snapshot} from '../banc-r9k-storage/store.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {screenPairs,policy as screenPolicy} from '../banc-r18i-fantome-references-privees/geometry.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function decode(s){ck(typeof s==='string'&&s.length>=28&&s.length<=32*1024*1024&&s.length%2===0&&/^[0-9a-f]+$/.test(s),'invalid-hex');return Uint8Array.from({length:s.length/2},(_,i)=>parseInt(s.slice(i*2,i*2+2),16))}
export async function inspectTechnicalInventory(seed,files,{active=()=>true,progress=()=>{},phase=()=>{},inflate}={}){
 ck(active(),'interrupted');
 phase('catalogue');
 const catalog=await buildCatalog(seed,files,{active,progress:(i,n)=>phase('catalogue',i,n)}),manifest=catalog.manifest,sources=sourceIndex(manifest);
 const read={primary:0,alternate:0,cyclocoach:0,coros:0},reasons={};let road=0,eligible=0,strict=0;const pauseTiers={1:0,2:0,3:0,excluded:0},pauseReasons={};let fractionalDeclared=0,boundedEndpoints=0;const gpsFindings={missingCoordinate:0,invalidCoordinate:0,missingTime:0,nonIncreasingTime:0,leadingMissing:0,trailingMissing:0,interiorMissing:0,shortGpsGap:0,longGpsGap:0};
 const statuses=['no-pause-observed','no-pause-provisional','pause-evidence','unknown'];
 const pauseEvidenceCounts=Object.fromEntries(statuses.map(k=>[k,0]));
 const joint=Object.fromEntries(statuses.map(k=>[k,{total:0,gpsCandidate:0,noLongGpsGap:0,noInteriorMissing:0,endpointBand:{within1s:0,within5s:0,within15s:0,over15s:0,unknown:0}}]));
 const gapEvidence={activitiesWithLongGaps:0,activitiesWithCompatibleTimerStops:0,activitiesWithUnexplainedGaps:0};
 const stopStatuses=['no-long-timer-stop-observed','long-timer-stop-observed','threshold-uncertain','unknown'];
 const minuteInventory=Object.fromEntries(stopStatuses.map(k=>[k,{activities:0,noLongGpsGap:0,noInteriorMissing:0,gpsCandidate:0,motionUncertain:0,endpointWithin5s:0}]));
 const stopCounts={'ordinary-stop':0,'traffic-stop':0,'presumed-pause':0,'threshold-uncertain':0};
 const stopReasons={};
 const observedSections={examined:0,candidates:0,withShortGaps:0,reasons:{}};
 const traces=[],privateCandidates=[];let gapless=0,totalPoints=0,capacityExceeded=false;
 function endpointBand(messages){
  const session=messages.find(m=>m.global===18)?.fields;
  if(!Number.isSafeInteger(session?.[2])||!Number.isSafeInteger(session?.[7]))return 'unknown';
  const p=records(messages).filter(r=>Number.isSafeInteger(r.time)&&Number.isFinite(r.lat)&&Number.isFinite(r.lon)&&Math.abs(r.lat)<=90&&Math.abs(r.lon)<=180&&!(r.lat===0&&r.lon===0));
  if(p.length<2)return 'unknown';
  const offset=Math.max(Math.abs((p[0].time-session[2])*1000),Math.abs((p.at(-1).time-session[2])*1000-session[7]));
  return offset<=1000?'within1s':offset<=5000?'within5s':offset<=15000?'within15s':'over15s';
 }
 async function visit(bytes,source,declaredId){
  ck(active()&&bytes.length>=14&&bytes.length<=16*1024*1024,'invalid-original');
  const id=await hash(bytes);ck(active()&&(declaredId===undefined||id===declaredId),'hash-divergent');
  const entry=sources[source].get(id);ck(entry,'unknown-or-duplicate-original');sources[source].delete(id);read[source]++;read[entry.role]++;
  if(entry.role==='primary'&&entry.kind==='road'){
   road++;
   const raw=bytes.slice().buffer;checkEnvelope(raw);const messages=readFIT(raw),elapsed=messages.find(x=>x.global===18)?.fields[7];
   if(Number.isSafeInteger(elapsed)&&elapsed%1000!==0)fractionalDeclared++;
   const r=inspectGpsRecords(messages,{active}),e=analyzePauseEvidence(messages,{active});
   const t=inspectStopIntervals(messages,{active}),u=minuteInventory[t.status];
   ck(u,'stop-status-invalid');
   if(t.status==='no-long-timer-stop-observed'&&r.diagnostics.longGpsGap===0&&r.diagnostics.interiorMissing===0){
    observedSections.examined++;
    const v=reviewObservedRoute(messages,{active});
    if(v.status==='observed-section-candidate'){observedSections.candidates++;if(v.trace.gaps.length)observedSections.withShortGaps++;else{gapless++;totalPoints+=v.trace.points.length;if(gapless>screenPolicy.maxCandidates||totalPoints>screenPolicy.maxPoints){capacityExceeded=true;traces.length=0;privateCandidates.length=0}else if(!capacityExceeded){traces.push(v.trace);const s=messages.find(x=>x.global===18).fields;privateCandidates.push({id,source,startFitSeconds:s[2],observedElapsedS:v.trace.elapsedS,observedLengthM:v.trace.lengthM,startOffsetMs:v.trace.startOffsetMs,endOffsetMs:v.trace.endOffsetMs})}}}
    else observedSections.reasons[v.reason]=(observedSections.reasons[v.reason]??0)+1;
   }
   u.activities++;
   if(r.diagnostics.longGpsGap===0)u.noLongGpsGap++;
   if(r.diagnostics.interiorMissing===0)u.noInteriorMissing++;
   if(r.observedReplayCandidate)u.gpsCandidate++;
   if(t.motionUncertain!==false)u.motionUncertain++;
   if(['within1s','within5s'].includes(endpointBand(messages)))u.endpointWithin5s++;
   if(t.counts)for(const k of Object.keys(stopCounts))stopCounts[k]+=t.counts[k];
   if(t.status==='unknown')stopReasons[t.reason]=(stopReasons[t.reason]??0)+1;
   ck(statuses.includes(e.status),'pause-status-invalid');
   pauseEvidenceCounts[e.status]++;
   const j=joint[e.status];j.total++;if(r.observedReplayCandidate)j.gpsCandidate++;
   if(r.diagnostics.longGpsGap===0)j.noLongGpsGap++;
   if(r.diagnostics.interiorMissing===0)j.noInteriorMissing++;
   j.endpointBand[endpointBand(messages)]++;
   if(e.gpsLongGaps>0)gapEvidence.activitiesWithLongGaps++;
   if(e.gapsWithTimerStop>0)gapEvidence.activitiesWithCompatibleTimerStops++;
   if(e.gapsUnexplained>0)gapEvidence.activitiesWithUnexplainedGaps++;
   for(const k of Object.keys(gpsFindings))if(r.diagnostics[k]>0)gpsFindings[k]++;
   if(r.observedReplayCandidate===true){eligible++;if(r.trace.timerStrict)strict++;if(!r.trace.boundaryExact)boundedEndpoints++;const p=r.pauseEvidence;pauseTiers[p.tier??'excluded']++;if(p.tier===null)pauseReasons[p.reason]=(pauseReasons[p.reason]??0)+1}
   else reasons[r.reason]=(reasons[r.reason]??0)+1;
  }
  progress(read.primary+read.alternate,manifest.plan.originalFilesRepresented);ck(active(),'interrupted');
 }
 phase('archives');
 let doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await seed.json.arrayBuffer()));
 ck(doc?.format==='CycloCoach'&&doc.version===1&&Array.isArray(doc.rides)&&Array.isArray(doc.settings)&&doc.rides.length===manifest.plan.legacyFiles&&same(auditSettings(doc.settings),manifest.settingsAudit),'archive-divergent');
 for(const r of doc.rides)await visit(decode(r.fit),'cyclocoach',r.id);doc=null;
 const z=await seed.zip.arrayBuffer();
 for(const e of directory(z)){ck(active(),'interrupted');const b=await extract(z,e,{active,inflate});if(!e.directory&&/\.fit$/i.test(e.name))await visit(b,'coros')}
 for(let i=0;i<files.length;i++){ck(active(),'interrupted');await visit(new Uint8Array(await files[i].arrayBuffer()),'coros',catalog.rows[i].id)}
 ck(sources.cyclocoach.size===0&&sources.coros.size===0&&read.primary===manifest.activities.length&&read.alternate===manifest.plan.paired&&read.primary+read.alternate===manifest.plan.originalFilesRepresented&&road===manifest.plan.typeCounts.road&&eligible+Object.values(reasons).reduce((a,b)=>a+b,0)===road,'inventory-divergent');
 ck(active()&&Object.values(pauseTiers).reduce((a,b)=>a+b,0)===eligible&&Object.values(pauseReasons).reduce((a,b)=>a+b,0)===pauseTiers.excluded,'pause-inventory-divergent');
 ck(Object.values(pauseEvidenceCounts).reduce((a,b)=>a+b,0)===road&&Object.values(joint).reduce((a,b)=>a+b.gpsCandidate,0)===eligible,'joint-inventory-divergent');
 ck(Object.values(minuteInventory).reduce((a,b)=>a+b.activities,0)===road&&Object.values(stopReasons).reduce((a,b)=>a+b,0)===minuteInventory.unknown.activities,'minute-inventory-divergent');
 ck(observedSections.examined===observedSections.candidates+Object.values(observedSections.reasons).reduce((a,b)=>a+b,0),'observed-sections-divergent');
 phase('geometrie');
 const pairScreen=capacityExceeded?{candidates:gapless,pairsExamined:0,potentialSameDirection:0,complete:false,reason:'inventory-capacity',routeIdentityProven:false,referenceApproved:false}:screenPairs(traces,{active});
 const {privateMatches=[],...aggregate}=pairScreen;
 const privateReview=pairScreen.complete?{candidates:privateCandidates,matches:privateMatches.map(([i,j])=>[privateCandidates[i].id,privateCandidates[j].id])}:null;
 return {schema:'R18I-technical-inventory-v1',pairScreen:aggregate,privateReview,observedSections,minuteInventory,stopCounts,stopReasons,read,road,eligible,strict,reasons,fractionalDeclared,boundedEndpoints,gpsFindings,pauseEvidenceCounts,joint,gapEvidence,pauseTiers,pauseReasons,catalogSource:catalog.source,privateIndependentHashes:catalog.rows.map(r=>r.id),archiveIntegrityVerified:true,originalsPreserved:true,activePrescription:false,routeFeasibilityVerified:false,weatherQualified:false,realExecutionAuthorized:false};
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
export function publicSummary(r){return {schema:r.schema,status:'read-success',pairScreen:r.pairScreen,observedSections:r.observedSections,observedSectionOnly:true,referenceApproved:false,minuteInventory:r.minuteInventory,stopCounts:r.stopCounts,stopReasons:r.stopReasons,thresholdSeconds:60,timerIntervalsOnly:true,physicalAbsenceOfLongStopsProven:false,activities:r.read.primary,roadActivities:r.road,eligibleObservedReplay:r.eligible,fractionalDeclared:r.fractionalDeclared,boundedEndpoints:r.boundedEndpoints,gpsFindings:r.gpsFindings,pauseEvidenceCounts:r.pauseEvidenceCounts,joint:r.joint,gapEvidence:r.gapEvidence,fullSessionReplayProven:false,strictTimerAmongEligible:r.strict,rejectionReasons:r.reasons,pauseTiers:r.pauseTiers,pauseRejectionReasons:r.pauseReasons,originalFingerprintsRechecked:r.originalFingerprintsRechecked===true,archiveIntegrityVerified:r.archiveIntegrityVerified,localHistoryRead:r.localHistoryRead===true,originalsPreserved:true,activePrescription:false,routeFeasibilityVerified:false,weatherQualified:false,privateValuesExported:false,realExecutionAuthorized:false}}
