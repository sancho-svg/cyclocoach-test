// R4-P15: full synthetic catalogue, durable registry and independent checkpoint.
// A transition review is read-only. No migration or activation.
import {createAssociationCatalog,fingerprint} from './association.mjs';
import {createDurableLinks} from './durable-links.mjs';
import {createCheckpoint} from './anchor-checkpoint.mjs';
import {inspectDurableAnalysis} from './anchored-analysis.mjs';
import {inspectCatalogTransition} from './catalog-transition.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const copy=structuredClone,eq=async(a,b)=>await fingerprint(a)===await fingerprint(b);
export async function connectCatalogue({mode,readSources,registryPort,anchorPort,exclusive}){
 check(mode==='simulation'&&typeof readSources==='function','Contexte fictif requis');
 const capture=async()=>{const s=copy(await readSources());check(s&&Object.keys(s).sort().join(',')==='files,sessions','Sources incompatibles');return {s,c:await createAssociationCatalog({mode,...s})}};
 const {c}=await capture();
 const r=createDurableLinks({mode,catalog:c,port:registryPort});
 const checkpoint=createCheckpoint({mode,catalog:c,registryPort,anchorPort,exclusive});
 const current=async()=>{const x=await capture();check(x.c.head===c.head,'Catalogue modifié : transition explicite requise');return x};
 async function readAnchor(){await current();const a=await checkpoint.readAnchor();await current();return a}
 async function initialize(){await current();const t=await r.initialize();await checkpoint.initialize(t);await current();return t}
 async function append(action,expected){const a=copy(action),t=copy(expected);await current();const result=await checkpoint.append(a,t);await current();return result}
 async function analyze(key,clock=null){await current();return inspectDurableAnalysis({mode,port:registryPort,readSources:async()=> (await current()).s,readAnchor,key,clock});}
 async function reviewTransition(nextSources){const next=copy(nextSources);check(next&&Object.keys(next).sort().join(',')==='files,sessions','Sources incompatibles');const a=await readAnchor(),v=await r.verify(a.token),newCatalog=await createAssociationCatalog({mode,...next});check(newCatalog.head!==c.head,'Catalogue identique');const review=await inspectCatalogTransition({mode,oldCatalog:c,newCatalog,oldRegistryArchive:v.archive,trustedRegistryHead:a.token.head});check(await eq(a,await readAnchor()),'Ancre modifiée pendant revue');const body={schema:'R4-P15-review-v1',mode,anchor:a,review,activationAuthorized:false};return {...body,proofHash:await fingerprint(body)}}
 async function verifyTransition(reviewed,nextSources){const old=copy(reviewed),fresh=await reviewTransition(nextSources);check(await eq(old,fresh),'Revue périmée ou altérée');return fresh}
 return Object.freeze({catalogHead:c.head,initialize,append,readAnchor,analyze,reviewTransition,verifyTransition});
}
