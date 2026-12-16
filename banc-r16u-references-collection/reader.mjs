// R16U — independent FIT collection and archived reference windows, read-only simulation. All inventory is checked
// before results are returned. Integrity does not prove sensor calibration or protocol.
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {verify,hash} from '../banc-r8f2-stockage/storage.mjs';
import {directory,extract} from '../banc-r8b-sources/zip.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
import {auditSettings} from '../banc-r8e-parametres/settings.mjs';
import {sourceIndex,consume} from '../banc-r8g-lecture/reader.mjs';
import {extractIndoorReference} from '../banc-r14f-reference-fit/extract.mjs';
import {extractRoadReference} from '../banc-r14g-reference-route/extract.mjs';
import {qualifyIntervalWeather} from '../banc-r14h-meteo-reference/interval-weather.mjs';
const check=(x,m)=>{if(!x)throw Error(m)},isHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function indexRequests(manifest,requests){
 check(Array.isArray(requests)&&requests.length<=500,'invalid-requests');
 const primary=new Map(manifest.activities.map(a=>[a.primary.id,a])),out=new Map();
 for(const r of requests){
  check(isHash(r?.activityId)&&primary.has(r.activityId)&&!out.has(r.activityId),'unknown-or-duplicate-request');
  check(Number.isInteger(r.startOffsetS)&&r.startOffsetS>=600&&r.startOffsetS<=86400&&Number.isInteger(r.durationS)&&r.durationS>=1200&&r.durationS<=7200&&r.durationS%60===0,'invalid-reference-window');
  check(r.evidence?.activityId===r.activityId&&r.evidence?.source==='simulation-fixture','unbound-evidence');
  out.set(r.activityId,r);
 }
 return out;
}
export function extractSelected(m,kind,r,now){
 // Identity and primary/CRC checks are established by the reader, not by metadata.
 // Other qualifications are still only explicit simulation inputs.
 const meta={...r.evidence,activityId:r.activityId,primary:true,archiveIntegrityVerified:true};
 const args={mode:'simulation',messages:m,meta,startOffsetS:r.startOffsetS,durationS:r.durationS};
 if(kind==='indoor')return extractIndoorReference(args);
 if(kind==='road'){
  const w=qualifyIntervalWeather({...args,activityId:r.activityId,archive:r.weatherArchive,now});
  if(!w.weather)return {record:null,reason:w.reason};
  return extractRoadReference({...args,meta:{...meta,weather:w.weather}});
 }
 return {record:null,reason:'unsupported-activity-kind'};
}
function decode(s){check(typeof s==='string'&&s.length>=28&&s.length<=32*1024*1024&&s.length%2===0&&/^[0-9a-f]+$/.test(s),'FIT historique invalide');const b=new Uint8Array(s.length/2);for(let i=0;i<b.length;i++)b[i]=parseInt(s.slice(i*2,i*2+2),16);return b;}
export async function inspectReferenceCollection(bundle,files,{mode,requests,now,active=()=>true,progress=()=>{},inflate}={}){
 check(mode==='simulation'&&Number.isSafeInteger(now)&&now>=0,'simulation-required');
 const guard=()=>check(active(),'Interruption');guard();await verify(bundle,{active});guard();
 const catalog=await buildCatalog(bundle,files,{active}),manifest=catalog.manifest,sources=sourceIndex(manifest),selected=indexRequests(manifest,requests);
 const read={cyclocoach:0,coros:0,primary:0,alternate:0},kindCount={road:0,indoor:0,virtual:0},records=[],reasons={};let inspected=0;
 async function inspect(bytes,source,declaredId){
  guard();const raw=bytes.slice().buffer;checkEnvelope(raw);const id=await hash(raw);guard();check(declaredId===undefined||id===declaredId,'Empreinte FIT divergente');
  const m=readFIT(raw),kind=classifyActivity(m).type,entry=consume(sources[source],id,kind);
  check(m.some(x=>x.global===20)&&Object.hasOwn(kindCount,kind),'FIT sans relevés ou type inconnu');
  read[source]++;read[entry.role]++;
  if(entry.role==='primary'){
   kindCount[kind]++;
   if(selected.has(id)){
    const r=extractSelected(m,kind,selected.get(id),now);inspected++;
    if(r.record)records.push(r.record);else reasons[r.reason]=(reasons[r.reason]??0)+1;
    selected.delete(id);
   }
  }
  progress(read.cyclocoach+read.coros,manifest.plan.originalFilesRepresented);guard();
 }
 let doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await bundle.json.arrayBuffer()));guard();
 check(doc?.format==='CycloCoach'&&doc.version===1&&Array.isArray(doc.rides)&&Array.isArray(doc.settings)&&doc.rides.length===manifest.plan.legacyFiles,'Archive historique incompatible');
 const audit=auditSettings(doc.settings);check(audit.settingsValuesValidated&&JSON.stringify(audit)===JSON.stringify(manifest.settingsAudit),'Paramètres divergents');
 for(const r of doc.rides)await inspect(decode(r.fit),'cyclocoach',r.id);doc=null;guard();
 const raw=await bundle.zip.arrayBuffer();guard();const entries=directory(raw);
 for(const e of entries){guard();const bytes=await extract(raw,e,{active,inflate});if(!e.directory&&/\.fit$/i.test(e.name))await inspect(bytes,'coros');}
 for(let i=0;i<files.length;i++){guard();await inspect(new Uint8Array(await files[i].arrayBuffer()),'coros',catalog.rows[i].id);}
 check(sources.cyclocoach.size===0&&sources.coros.size===0&&selected.size===0&&inspected===requests.length&&read.primary===manifest.activities.length&&read.alternate===manifest.plan.paired&&read.cyclocoach+read.coros===manifest.plan.originalFilesRepresented,'Inventaire incomplet');
 for(const k of Object.keys(kindCount))check(kindCount[k]===manifest.plan.typeCounts[k],'Répartition divergente');
 guard();
 return {records,catalogSource:catalog.source,summary:{schema:'R14I-reference-archive-v1',read,requested:requests.length,inspected,accepted:records.length,rejected:reasons,archivesVerified:2,indexVerified:true,allFitIntegrityVerified:true,primaryCountedOnce:true,readOnly:true,activeApplicationModified:false,simulation:true,provenanceQualifiedBeyondIntegrity:false,activePrescription:false,learningEligible:false}};
}
export const publicSummary=r=>r.summary;

import {combineReferenceEvidence} from '../banc-r14j-preuves-environnements/combine.mjs';
export async function reviewCollectionEvidence(bundle,files,{mode,requests,referenceByKind,trend,feel,now,active=()=>true,progress,inflate}={}){
 check(mode==='simulation','simulation-required');
 const archive=await inspectReferenceCollection(bundle,files,{mode,requests,now,active,progress,inflate});
 check(active(),'Interruption');
 const result=combineReferenceEvidence({mode,archive,referenceByKind,trend,feel,now});
 check(active(),'Interruption');
 return {...result,collectionRead:archive.summary.read,independentFITs:files.length,realReferenceHistoryQualified:false};
}
