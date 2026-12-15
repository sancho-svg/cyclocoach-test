// R9Q: backup after a committed import, reconciliation on reopening.
// The two databases are not one transaction. A backup failure must never
// masquerade as an import rollback; current source is reconciled on reopening.
import {commitStored} from '../banc-r9m-import/import.mjs';
import {saveCurrent,reviewCurrent} from '../banc-r9p-generations/generations.mjs';
const check=(v,m)=>{if(!v)throw Error(m)};
export async function reconcile({save,review,active=()=>true}){
 let attempted=false,writeReported=false;
 try{
  check(active(),'Interruption');attempted=true;
  const w=await save();writeReported=w?.committed===true;
  check(w?.committed===true||w?.unchanged===true,'Sauvegarde non confirmée');
  check(active(),'Interruption');
  const r=await review();
  check(active()&&r?.report?.verified===true&&r.report.currentSourcesMatch===true&&r.report.reopened===true,'Relecture non confirmée');
  return {status:'verified',attempted,writeReported,newGeneration:writeReported,review:r};
 }catch{return {status:'pending-verification',attempted,writeReported,newGeneration:null,review:null};}
}
export async function afterImport(importer,synchronizer){
 const imported=await importer();
 if(imported?.report?.committed!==true)return {imported,backup:null};
 let backup;
 try{backup=await synchronizer()}catch{backup={status:'pending-verification',attempted:false,writeReported:false,newGeneration:null,review:null}}
 return {imported,backup};
}
export function syncCurrent(asOf,options={}){
 return reconcile({active:options.active,save:()=>saveCurrent(options),review:()=>reviewCurrent(asOf,options)});
}
export async function commitAndBackup(ticket,asOf,options={}){
 return afterImport(()=>commitStored(ticket,asOf,options),()=>syncCurrent(asOf,options));
}
export function publicStatus(result,trigger){
 check(['startup','retry','import'].includes(trigger),'Déclencheur inconnu');
 const r=result.review?.report;
 return {schema:'R9Q-auto-backup-v1',trigger,status:result.status,automaticTriggerIntegrated:true,attempted:result.attempted,writeReported:result.writeReported,newGeneration:result.newGeneration,activities:r?.activities??null,generations:r?.generations??null,retention:r?.retention??null,verified:result.status==='verified',currentSourcesMatch:r?.currentSourcesMatch===true,reopened:r?.reopened===true,activeApplicationModified:false,requiresReimport:false};
}
