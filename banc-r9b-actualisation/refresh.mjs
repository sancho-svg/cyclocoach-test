// R9B: candidate append-only refresh, never replace the sealed original.
import {verify} from '../banc-r8f2-stockage/storage.mjs';
import {prepareBundle} from '../banc-r8f2-stockage/sources.mjs';
import {inspectContext} from '../banc-r9a-contexte/bridge.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const identity=x=>JSON.stringify([x.id,x.kind,x.primary?.source,x.primary?.id,x.alternate?.source??null,x.alternate?.id??null,x.proof,x.reviewKey??null]);
export function compareManifests(before,after){
 check(before?.schema==='R8F-private-manifest-v1'&&after?.schema===before.schema&&Array.isArray(before.activities)&&Array.isArray(after.activities),'Index incompatible');
 const index=m=>{const a=new Map();for(const x of m.activities){check(typeof x.id==='string'&&!a.has(x.id),'Identifiant dupliqué');a.set(x.id,x);}return a;};
 const old=index(before),next=index(after);
 check(JSON.stringify(before.settingsAudit)===JSON.stringify(after.settingsAudit),'Paramètres modifiés');
 for(const [id,x] of old){check(next.has(id),'Activité historique absente');check(identity(next.get(id))===identity(x),'Provenance historique modifiée');}
 const added=[...next.values()].filter(x=>!old.has(x.id));
 check(added.every(x=>x.primary?.source==='coros'&&x.alternate===null),'Nouvelle activité hors source COROS');
 return {before:old.size,after:next.size,added:added.length,unchanged:old.size,byKind:Object.fromEntries(['road','indoor','virtual'].map(k=>[k,added.filter(x=>x.kind===k).length]))};
}
export async function prepareRefresh(before,newZip,asOf,options={}){
 const active=options.active??(()=>true),guard=()=>check(active(),'Actualisation interrompue');
 guard();await verify(before,{active});guard();
 const source=sourceIdentity(before),candidate=await prepareBundle(before.json,newZip,options);guard();
 check(candidate.jsonHash===before.jsonHash,'Archive historique modifiée');
 const summary=compareManifests(JSON.parse(before.index),JSON.parse(candidate.index));guard();
 const context=await inspectContext(candidate,asOf,options);guard();
 check(sourceIdentity(before).every((v,i)=>v===source[i]),'Source initiale changée');
 await verify(before,{active});guard();
 check(context.permissions.learning===false&&context.permissions.prescription===false,'Contexte non admissible');
 return {schema:'R9B-refresh-preview-v1',summary,context,candidate,baseSource:source,changed:summary.added>0,originalPreserved:true,persisted:false,activationAuthorized:false};
}
export function publicSummary(r){return {schema:r.schema,...r.summary,changed:r.changed,originalPreserved:r.originalPreserved,persisted:false,activationAuthorized:false,ageDays:r.context.ageDays,permissions:r.context.permissions};}
