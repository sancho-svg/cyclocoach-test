import {diagnoseTimer} from '../banc-r5-chrono/timer.mjs';
import {auditEntry} from '../banc-r10l-timer-audit/audit.mjs';
import {allocateTimer} from '../banc-r10j-local-coverage/coverage.mjs';
import {partitionHeart,verifyPartition} from '../banc-r10i-local-load/partition.mjs';
// R8G: re-read immutable R8F2 archive; exactly one primary per activity.
import {DB_NAME,readCandidate,verify,hash} from '../banc-r8f2-stockage/storage.mjs';
import {directory,extract} from '../banc-r8b-sources/zip.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
import {auditSettings} from '../banc-r8e-parametres/settings.mjs';
import {qualify,empty,aggregate,selectGate} from '../banc-r8h-durees/timing.mjs';
import {createHistory,observe,finish} from '../banc-r8k-audit/cohorts.mjs';
import {createPairs,observePairs,finishPairs} from '../banc-r8j-comparaisons/pairs.mjs';
import {createAudit,inspectRide,finishAudit} from '../banc-r8k-audit/audit.mjs';
import {createPower,observePower,finishPower} from '../banc-r8l-puissance/power.mjs';
import {createLoad,validateProfile,observeLoad,finishIndex} from '../banc-r8n-indice/load.mjs';
import {createDrift,observeDrift,finishDrift} from '../banc-r8o-derive/drift.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const int=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
const keys=['heart','cadence','speed','distance','altitude','gps','temperature','power','positivePower'];
export function coverage(rows){
 const counts=Object.fromEntries(keys.map(k=>[k,0]));
 for(const {fields:f} of rows){
  const valid={heart:int(f[3],25,250),cadence:int(f[4],0,220),speed:int(f[73]??f[6],0,50000),distance:int(f[5],0,0xfffffffe),altitude:int(f[78]??f[2],0,47500),gps:int(f[0],-1073741824,1073741824)&&int(f[1],-2147483648,2147483647),temperature:int(f[13],-50,85),power:int(f[7],0,65534),positivePower:int(f[7],1,65534)};
  for(const k of keys)if(valid[k])counts[k]++;
 }return {records:rows.length,counts};
}
const blank=()=>({files:0,records:0,filesWith:Object.fromEntries(keys.map(k=>[k,0])),recordsWith:Object.fromEntries(keys.map(k=>[k,0]))});
export function addCoverage(target,c){target.files++;target.records+=c.records;for(const k of keys){target.recordsWith[k]+=c.counts[k];if(c.counts[k]>0)target.filesWith[k]++;}return target;}
export function sourceIndex(manifest){
 const sources={cyclocoach:new Map(),coros:new Map()};
 for(const a of manifest.activities){
  for(const [role,r] of [['primary',a.primary],['alternate',a.alternate]]){
   if(r===null)continue;check(sources[r.source]&&!sources[r.source].has(r.id),'Référence dupliquée');
   sources[r.source].set(r.id,{kind:a.kind,role});
  }
 }return sources;
}
export function consume(map,id,kind){
 const entry=map.get(id);check(entry&&entry.kind===kind,'FIT absent de l’index, dupliqué ou classification divergente');map.delete(id);return entry;
}
function decode(s){check(typeof s==='string'&&s.length>=28&&s.length<=32*1024*1024&&s.length%2===0&&/^[0-9a-f]+$/.test(s),'FIT historique invalide');const b=new Uint8Array(s.length/2);for(let i=0;i<b.length;i++)b[i]=parseInt(s.slice(i*2,i*2+2),16);return b;}
export async function inspectOnce(bundle,files,{active=()=>true,progress=()=>{},inflate}={}){
 const guard=()=>check(active(),'Interruption');guard();
 const catalog=await buildCatalog(bundle,files,{active}),manifest=catalog.manifest,sources=sourceIndex(manifest);
 const primary={road:blank(),indoor:blank(),virtual:blank()},coros={road:blank(),indoor:blank(),virtual:blank()};
 const history=createHistory(),pairs=createPairs(),fineAudit=createAudit(),power=createPower(),load=createLoad(),drift=createDrift(),timing=empty();let unordered=0;const localEntries=[];
 const read={cyclocoach:0,coros:0,primary:0,alternate:0};
 async function inspect(bytes,source,declaredId){
  guard();const raw=bytes.slice().buffer;checkEnvelope(raw);const id=await hash(raw);guard();check(declaredId===undefined||id===declaredId,'Empreinte FIT divergente');
  const m=readFIT(raw),kind=classifyActivity(m).type,entry=consume(sources[source],id,kind),rows=m.filter(x=>x.global===20);check(rows.length>0&&primary[kind],'FIT sans relevés ou type inconnu');
  const c=coverage(rows);read[source]++;read[entry.role]++;
  if(entry.role==='primary'){addCoverage(primary[kind],c);const gate=selectGate(m),q=qualify(m,kind,{active,gate});aggregate(timing[kind],q);observeDrift(drift,m,kind,id,gate,q.ordered,active);observeLoad(load,m,kind,id,gate,q.ordered,active);const ref=load.entries.at(-1),partition=partitionHeart(m,gate,q.ordered,load.profile,{active});verifyPartition(partition,ref,load.profile);localEntries.push({id,kind,mode:gate.mode,partition,reference:ref,timer:allocateTimer(m,gate,partition),technical:auditEntry(kind,diagnoseTimer(m),gate,partition)});observePower(power,m,kind,id,gate,q.ordered,active);if(!q.ordered)unordered++;observe(history,m,kind,id,gate,q.ordered,active,r=>{observePairs(pairs,r);inspectRide(fineAudit,r);});}
  if(source==='coros')addCoverage(coros[kind],c);
  progress(read.cyclocoach+read.coros,manifest.plan.originalFilesRepresented);guard();
 }
 let doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await bundle.json.arrayBuffer()));guard();
 check(doc?.format==='CycloCoach'&&doc.version===1&&Array.isArray(doc.rides)&&Array.isArray(doc.settings)&&doc.rides.length===manifest.plan.legacyFiles,'Archive historique incompatible');
 const audit=auditSettings(doc.settings);check(audit.settingsValuesValidated&&JSON.stringify(audit)===JSON.stringify(manifest.settingsAudit),'Paramètres divergents');
 load.profile=validateProfile(doc.settings.find(x=>x.id==='profile')?.value);
 for(const r of doc.rides)await inspect(decode(r.fit),'cyclocoach',r.id);doc=null;guard();
 const raw=await bundle.zip.arrayBuffer();guard();const entries=directory(raw);
 for(const e of entries){guard();const bytes=await extract(raw,e,{active,inflate});if(!e.directory&&/\.fit$/i.test(e.name))await inspect(bytes,'coros');}
 for(let i=0;i<files.length;i++){guard();await inspect(new Uint8Array(await files[i].arrayBuffer()),'coros',catalog.rows[i].id);}
 check(sources.cyclocoach.size===0&&sources.coros.size===0&&read.primary===manifest.activities.length&&read.alternate===manifest.plan.paired&&read.cyclocoach+read.coros===manifest.plan.originalFilesRepresented,'Inventaire incomplet');
 for(const k of Object.keys(primary))check(primary[k].files===manifest.plan.typeCounts[k],'Répartition divergente');
 guard();const h=finish(history),p=finishPairs(pairs),w=finishPower(power,timing.indoor),l=finishIndex(load,timing),dr=finishDrift(drift,timing.indoor);check(h.summary.roadFiles===primary.road.files,'Historique routier incomplet');return {verifiedCatalog:catalog,privateLocalEntries:localEntries,privateDailyEntries:load.entries,privateDailyProfile:load.profile,catalogSource:catalog.source,schema:'R8O-history-drift-v1',read,timing,unordered,primary,coros,cadenceHistory:h.summary,sports:h.sports,pairHistory:p.summary,pairSports:p.sports,fineAudit:finishAudit(fineAudit,p.summary),powerHistory:w.summary,powerSport:w.sport,loadHistory:l.summary,loadSport:l.sport,indexHistory:l.index,indexSport:l.indexSport,driftHistory:dr.summary,driftSport:dr.sport,settingsCategories:audit.valid,archivesVerified:2,indexVerified:true,allFitIntegrityVerified:true,primaryCountedOnce:true,recordCountsNotDuration:true,clockPromotionAuthorized:false,gridChangeAuthorized:false,readOnly:true,activeApplicationModified:false,learningEligible:false,powerTransferToRoadAuthorized:false};
}
