// R4-P13: simulation, explicit independent anchors; never activates a result.
import {createAssociationCatalog,fingerprint} from './association.mjs';
import {createDurableLinks} from './durable-links.mjs';
import {buildAnalysisInput} from './analyse-input.mjs';
import {describeLinkedFit} from './fit-description.mjs';
import {verifyClockEvidence} from './clock-evidence.mjs';
const check=(v,m)=>{if(!v)throw Error(m)};
const exact=(v,k)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).sort().join(',')===k.slice().sort().join(',');
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const eq=async(a,b)=>await fingerprint(a)===await fingerprint(b);
const clone=structuredClone;
export async function inspectDurableAnalysis({mode,port,readSources,readAnchor,key,clock=null}){
 check(mode==='simulation'&&hash(key)&&typeof readSources==='function'&&typeof readAnchor==='function','Contexte fictif et lecteurs requis');
 const clockSnapshot=clone(clock);
 async function capture(){
  const a=clone(await readAnchor());
  check(exact(a,['catalogHead','token'])&&hash(a.catalogHead)&&exact(a.token,['revision','head','seal'])&&Number.isSafeInteger(a.token.revision)&&a.token.revision>=0&&hash(a.token.head)&&hash(a.token.seal),'Ancre indépendante invalide');
  const s=clone(await readSources());check(exact(s,['sessions','files']),'Sources invalides');
  const c=await createAssociationCatalog({mode,...s});check(c.head===a.catalogHead,'Catalogue périmé');
  const d=createDurableLinks({mode,catalog:c,port});const verified=await d.verify(a.token);
  check(await eq(a,clone(await readAnchor())),'Ancre modifiée pendant lecture');
  return {a,s,c,d,verified};
 }
 const x=await capture();
 const current={mode,...x.s,registryArchive:x.verified.archive,trustedCatalogHead:x.a.catalogHead,trustedRegistryHead:x.a.token.head,key};
 const receipt=await buildAnalysisInput(current),description=await describeLinkedFit(receipt,current);
 let clockEvidence=null;
 if(clockSnapshot!==null){
  check(exact(clockSnapshot,['result','input']),'Preuve horloge invalide');
  clockEvidence=await verifyClockEvidence(clockSnapshot.result,clockSnapshot.input);
  const b=receipt.binding;
  check(await eq(clockEvidence.binding,{sessionId:b.sessionId,journalHead:b.journalHead,fileSha256:b.fileSha256}),'Preuve horloge étrangère');
 }
 const y=await capture();check(await eq(x.a,y.a)&&await eq(x.verified.archive,y.verified.archive),'Registre modifié pendant analyse');
 const body={schema:'R4-P13-v1',mode,anchor:x.a,receipt,description,clockEvidence,scope:'checked-snapshot-only',realSynchronizationProven:false,phaseAttributionAuthorized:false,officialScore:null,learningEligible:false,activated:false};
 return {...body,proofHash:await fingerprint(body)};
}
export async function verifyDurableAnalysis(result,options){const old=clone(result),fresh=await inspectDurableAnalysis(options);check(await eq(old,fresh),'Analyse périmée ou altérée');return fresh;}
