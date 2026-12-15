import {REAL,PREFIX,emptyLedger,reconcile} from '../banc-r10o-local-confirmations/ledger.mjs';
import {canonicalLedger} from '../banc-r10p-calendar-backup/backup.mjs';
function recoveryPlan(saved,current,snapshot){
 const a=canonicalLedger(saved),b=canonicalLedger(current),r=reconcile(saved,snapshot);
 const count=saved.records.length,unverifiable=count-r.valid.length-r.stale.length;
 if(unverifiable<0)throw Error('Inventaire divergent');
 let status;
 if(a===b)status='identical';
 else if(current.revision!==0||current.records.length!==0)status='existing-journal';
 else if(!count||saved.revision===0)status='empty-backup';
 else if(r.stale.length||unverifiable)status='source-unverified';
 else status='eligible';
 return {status,records:count,valid:r.valid.length,stale:r.stale.length,unverifiable,eligible:status==='eligible',writes:0};
}
function recoverEmpty(db,saved,snapshot,{active=()=>true,explicit=false,abortForTest=false}={}){
 if(!db||!(db.name===REAL||db.name.startsWith(PREFIX))||!explicit)throw Error('Restauration non autorisée');
 const payload=canonicalLedger(saved),copy=JSON.parse(payload);
 return new Promise((ok,no)=>{
 const tx=db.transaction('ledger','readwrite'),store=tx.objectStore('ledger'),req=store.get('head');let result;
 tx.oncomplete=()=>ok(result);tx.onabort=()=>no(Error('Restauration refusée ou annulée'));tx.onerror=()=>no(Error('Transaction refusée'));
 req.onsuccess=()=>{try{if(!active())return tx.abort();const current=req.result??emptyLedger(),plan=recoveryPlan(copy,current,snapshot);
 if(plan.status==='identical'){result={status:'identical',written:false};return}
 if(!plan.eligible||abortForTest)return tx.abort();store.put(copy,'head');result={status:'restored',written:true};
 }catch{try{tx.abort()}catch{}}};
 });
}
export {recoveryPlan,recoverEmpty};
