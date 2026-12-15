// R9S: single history service for future integration. Recovery is explicit, never a fallback.
import {readSeed,prepareStored} from '../banc-r9m-import/import.mjs';
import {commitAndBackup,syncCurrent,publicStatus} from '../banc-r9q-auto-backup/sync.mjs';
import {openDB as openLive,inspect as inspectLive} from '../banc-r9k-storage/store.mjs';
import {openDB as openRecovery,read as readRecoveryRecord,importExternal} from '../banc-r9r-external/external.mjs';
import {validate} from '../banc-r9o-recovery/restore.mjs';
import {inspectCollection} from '../banc-r9j-collection/reader.mjs';
import {buildContext,sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {reviewContext,publicSummary,lines} from '../banc-r9d-coach/review.mjs';
import {requireCollection} from '../banc-r9l-direct/reader.mjs';
import {makeStoredBackup} from '../banc-r9n-backup/backup.mjs';
const check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function analyze(seed,collection,asOf,options={}){
 const active=options.active??(()=>true);check(active(),'Interruption');requireCollection(seed,collection);
 const raw=await inspectCollection(seed,collection.files,options);
 check(active()&&same(raw.catalogSource,collection.head.catalog)&&raw.read.primary===collection.catalog.manifest.activities.length,'Calculs hors source');
 const context=buildContext(raw,raw.catalogSource,asOf),review=reviewContext(context);
 check(context.readOnly&&Object.values(context.permissions).every(v=>v===false),'Contexte non admissible');
 return {head:collection.head,context,summary:publicSummary(review),display:lines(review)};
}
async function live(options){
 const seed=await readSeed(),db=await openLive();try{return {seed,collection:requireCollection(seed,await inspectLive(db,seed,options))}}finally{db.close()}
}
export async function current(asOf,options={}){
 const active=options.active??(()=>true),{seed,collection}=await live(options),r=await analyze(seed,collection,asOf,options);
 const after=await live(options);check(active()&&same(sourceIdentity(after.seed),sourceIdentity(seed))&&same(after.collection.head,r.head),'Historique modifié pendant lecture');return r;
}
// No reads of the original archive or independent live collection on this path.
export async function recovered(asOf,options={},name){
 const active=options.active??(()=>true);check(active(),'Interruption');
 const db=await openRecovery(name);let candidate;try{candidate=await readRecoveryRecord(db)}finally{db.close()}
 const {seed,collection}=await validate(candidate,options),r=await analyze(seed,collection,asOf,options);
 const again=await openRecovery(name);let last;try{last=await readRecoveryRecord(again)}finally{again.close()}
 await validate(last,options);check(active()&&same(last.head,r.head),'Récupération modifiée pendant lecture');return r;
}
export function compare(a,b){
 check(a?.context?.readOnly===true&&b?.context?.readOnly===true&&same(a.head,b.head)&&same(a.context,b.context),'Contexte récupéré différent de la source courante');return true;
}
// Stable explicit operations; no implicit selection of a recovered state.
export const historyService=Object.freeze({
 current, recovered, preview:prepareStored, import:commitAndBackup,
 reconcile:syncCurrent, export:makeStoredBackup, recoverFile:importExternal
});
export async function audit(asOf,options={}){
 const a=await historyService.current(asOf,options),b=await historyService.recovered(asOf,options);compare(a,b);
 const s=publicStatus(await historyService.reconcile(asOf,options),'startup');
 const after=await historyService.current(asOf,options);
 check(compare(a,after)&&s.verified&&s.activities===a.summary.context.activities,'Sauvegarde ou source divergente');
 return {report:{schema:'R9S-history-service-v1',activities:a.summary.context.activities,independentFITs:a.head.count,fullContextEqual:true,recoveredAutonomously:true,explicitRecoveryOnly:true,backup:s,verified:true,readOnlyContext:true,activeApplicationModified:false,activationAuthorized:false,coach:a.summary},display:a.display};
}
