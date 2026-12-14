// R4-P5 / P6 — read-only experimental gate. Fake sources only, no FIT decoding.
import {createAssociationCatalog,fingerprint} from './association.mjs';
import {createLinkRegistry} from './registry.mjs';
const require=(ok,msg)=>{if(!ok)throw Error(msg)};
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const copy=structuredClone;
// The two anchors MUST be supplied by an independent trusted store in production.
// This experiment receives them from its test harness. No signature or authorization.
export async function buildAnalysisInput({mode,sessions,files,registryArchive,trustedCatalogHead,trustedRegistryHead,key}){
 require(mode==='simulation'&&hash(trustedCatalogHead)&&hash(trustedRegistryHead)&&hash(key),'Contexte fictif et ancres requis');
 const inputs=copy({sessions,files,registryArchive});
 const catalog=await createAssociationCatalog({mode,sessions:inputs.sessions,files:inputs.files});
 require(catalog.head===trustedCatalogHead,'Catalogue périmé ou non concordant');
 const registry=await createLinkRegistry(catalog,{mode,archive:inputs.registryArchive,trustedHead:trustedRegistryHead});
 require(registry.head===trustedRegistryHead,'Registre non concordant');
 const associated=registry.links().find(l=>l.key===key);
 require(associated,'Association active requise');
 const data=catalog.view(),binding=associated.binding;
 const source=data.files.find(f=>f.sha256===binding.fileSha256),session=data.sessions.find(s=>s.sessionId===binding.sessionId);
 const report=registry.report(key).journalReport;
 require(source&&session&&session.lifecycle==='stopped'&&session.head===binding.journalHead&&source.metadataHash===binding.metadataHash,'Sources non concordantes');
 require(report.reference.sessionId===binding.sessionId&&report.reference.prescriptionId===binding.prescriptionId,'Prescription non concordante');
 const confirmation=registry.export().events.filter(e=>e.action.key===key).at(-1);
 require(confirmation?.action.type==='link','Confirmation active introuvable');
 const groups=new Map();let total=0,inside=0,outside=0;
 for(const a of report.intervals){
  require(a.from===total&&Number.isSafeInteger(a.to)&&a.to>a.from&&['prescribed','outside'].includes(a.kind),'Chronologie incohérente');
  const r=report.revisions.find(r=>r.sha256===a.reference.revisionHash&&r.version===a.reference.revision);
  require(r&&a.reference.sessionId===binding.sessionId&&a.reference.prescriptionId===binding.prescriptionId,'Révision incohérente');
  const p=r.plan.phases.find(p=>p.id===a.reference.phaseId);
  require((a.kind==='outside'&&a.reference.phaseId===null)||(a.kind==='prescribed'&&p),'Phase incohérente');
  const seconds=a.to-a.from,k=JSON.stringify([r.sha256,a.reference.phaseId,a.kind]);
  if(!groups.has(k))groups.set(k,{revision:r.version,revisionHash:r.sha256,phaseId:a.reference.phaseId,kind:a.kind,seconds:0,target:p?copy(p.cadence):null});
  groups.get(k).seconds+=seconds;total=a.to;if(a.kind==='outside')outside+=seconds;else inside+=seconds;
 }
 require(total===report.activeSeconds&&inside===report.prescribedSeconds&&outside===report.outsideSeconds,'Durées non réconciliées');
 const body={schema:'R4-P5-v1',mode,anchors:{catalogHead:catalog.head,registryHead:registry.head},key,binding,confirmation:{eventHash:confirmation.sha256,at:confirmation.action.at,reason:confirmation.action.reason,candidateStatus:associated.status},provenance:{fitOriginalSha256:source.sha256,metadataHash:source.metadataHash,metadataSource:source.metadata.source,journalHead:session.head},observation:{activeSeconds:total,prescribedSeconds:inside,outsideSeconds:outside,unknownGaps:copy(report.unknownGaps),groups:[...groups.values()],sampleCount:report.samples.length,validCadenceSampleCount:report.samples.filter(s=>s.cadence!==null).length,adherence:null},fitMetrics:null,officialScore:null,learningEligible:false,activated:false};
 return {...body,receiptHash:await fingerprint(body)};
}
// P6: rederive from current independently anchored sources; a self-rehashed receipt is not enough.
export async function verifyAnalysisInput(receipt,current){
 require(receipt&&receipt.schema==='R4-P5-v1'&&hash(receipt.receiptHash),'Reçu invalide');
 const supplied=copy(receipt),{receiptHash,...body}=supplied;
 require(await fingerprint(body)===receiptHash,'Reçu altéré');
 const fresh=await buildAnalysisInput(current);
 require(await fingerprint(supplied)===await fingerprint(fresh),'Reçu périmé ou non concordant');
 return {schema:'R4-P6-v1',mode:'simulation',receiptHash:fresh.receiptHash,sourceCompatible:true,fitMetricsAvailable:false,learningEligible:false,officialScore:null,activated:false};
}
