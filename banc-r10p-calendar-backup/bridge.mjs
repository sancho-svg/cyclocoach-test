import {inspectConfirmations,review} from '../banc-r10o-local-confirmations/bridge.mjs';
import {openLedger,readLedger} from '../banc-r10o-local-confirmations/ledger.mjs';
import {canonicalLedger,classifyBackup,encodeBackup,decodeBackup} from './backup.mjs';
export async function inspectBackup(now,options={}){
 const active=options.active??(()=>true),state=await inspectConfirmations(now,options),db=await openLedger();let current;try{current=await readLedger(db)}finally{db.close()}
 if(!active()||canonicalLedger(current)!==canonicalLedger(state.ledger))throw Error('Journal changé pendant la lecture');
 const encoded=await encodeBackup(current),decoded=await decodeBackup(encoded),r=classifyBackup(decoded,current,state.snapshot),v=review(state);
 if(!active()||!r.sameContent||r.validDays!==v.report.confirmedDays||r.staleDays!==v.report.staleDays)throw Error('Sauvegarde divergente');
 return {encoded,state,report:{...v.report,schema:'R10P-calendar-backup-review-v1',ledgerRecords:current.records.length,reopened:true,backupRoundTripVerified:true,restoreAuthorized:false,backupDownloaded:false},display:v.display+'\nJournal relu après réouverture ; sauvegarde autonome encodée et relue sans écriture.'};
}
export async function inspectExternal(text,result){
 const l=await decodeBackup(text),db=await openLedger();let current;try{current=await readLedger(db)}finally{db.close()}
 if(canonicalLedger(current)!==canonicalLedger(result.state.ledger))throw Error('Journal changé : relire avant comparaison');
 return classifyBackup(l,current,result.state.snapshot);
}