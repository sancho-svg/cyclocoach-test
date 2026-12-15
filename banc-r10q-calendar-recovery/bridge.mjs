import {inspectConfirmations,review} from '../banc-r10o-local-confirmations/bridge.mjs';
import {openLedger,readLedger} from '../banc-r10o-local-confirmations/ledger.mjs';
import {canonicalLedger,decodeBackup,encodeBackup} from '../banc-r10p-calendar-backup/backup.mjs';
import {recoveryPlan,recoverEmpty} from './recovery.mjs';
export async function previewRecovery(now,options={}){
 const active=options.active??(()=>true),state=await inspectConfirmations(now,options),copy=await decodeBackup(await encodeBackup(state.ledger)),plan=recoveryPlan(copy,state.ledger,state.snapshot);
 if(!active()||plan.status!=='identical')throw Error('Journal divergent');
 return {state,report:{...review(state).report,schema:'R10Q-calendar-recovery-review-v1',identicalReplayVerified:true,ledgerRecords:copy.records.length,realRestorationPerformed:false,restoreAuthorized:false},display:'Journal actuel : '+copy.records.length+' confirmations sauvegardées. Une restauration identique serait sans écriture.'};
}
export async function checkFile(text,options={}){
 const saved=await decodeBackup(text),active=options.active??(()=>true),r=await previewRecovery(Date.now(),options),plan=recoveryPlan(saved,r.state.ledger,r.state.snapshot);
 if(!active())throw Error('Interruption');
 return {...r,saved,plan,report:{...r.report,externalBackupVerified:true,externalRecords:plan.records,externalValid:plan.valid,externalStale:plan.stale,externalUnverifiable:plan.unverifiable,recoveryStatus:plan.status,restoreAuthorized:plan.eligible}};
}
export async function restoreFile(previous,options={}){
 const active=options.active??(()=>true);
 if(!previous?.plan?.eligible||options.explicit!==true)throw Error('Confirmation de restauration requise');
 const fresh=await inspectConfirmations(Date.now(),options),plan=recoveryPlan(previous.saved,fresh.ledger,fresh.snapshot);
 if(!active()||!plan.eligible||JSON.stringify(previous.state.snapshot)!==JSON.stringify(fresh.snapshot))throw Error('Source changée : refaire la vérification');
 const db=await openLedger();let result,current;try{result=await recoverEmpty(db,previous.saved,fresh.snapshot,{active,explicit:true});current=await readLedger(db)}finally{db.close()}
 if(!active()||canonicalLedger(current)!==canonicalLedger(previous.saved))throw Error('Écriture éventuellement terminée : relire le journal');
 const verified=await inspectConfirmations(Date.now(),options),p=recoveryPlan(previous.saved,verified.ledger,verified.snapshot);
 if(!active()||p.status!=='identical'||p.valid!==p.records)throw Error('Journal restauré mais provenance à vérifier');
 return {state:verified,report:{...review(verified).report,schema:'R10Q-calendar-recovery-review-v1',ledgerRecords:current.records.length,realRestorationPerformed:result.written,restoreAuthorized:false,recoveryStatus:'identical'},display:'Restauration relue et vérifiée.'};
}