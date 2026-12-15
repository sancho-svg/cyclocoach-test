// R10Z: preview and explicit recovery of the private solutions ledger. No automatic import.
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {openLedger,readLedger,decodeBackup,backupText,restoreBackup,REAL} from '../banc-r10w-solutions/ledger.mjs';
import {attachMemory,inspectMemory} from './memory-r10y.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
export async function inspectMemoryBackup(state,text,{now=()=>Date.now(),active=()=>true}={}){
 const at=now();ck(active()&&state?.date===localDay(at)&&state.report?.solutionsReadVerified===true,'Mémoire ou contexte à relire');
 const saved=await decodeBackup(text,at);
 ck(active()&&localDay(now())===state.date,'Lecture interrompue');
 const same=backupText(state.memory,at)===backupText(saved,at);
 const status=same?'identical':state.memory.revision===0&&state.memory.records.length===0&&saved.records.length>0?'eligible':'refused';
 return {status,records:saved.records.length,revision:saved.revision,expectedRevision:state.memory.revision,expectedCanonical:backupText(state.memory,at),expectedSavedCanonical:backupText(saved,at),date:state.date,activePrescription:false,persisted:false};
}
export async function restoreMemory(state,text,ticket,{explicit=false,active=()=>true,now=()=>Date.now(),name=REAL}={}){
 ck(explicit===true&&active()&&ticket?.date===state.date&&localDay(now())===state.date,'Restauration non confirmée');
 const fresh=await inspectMemory(state,{active,now,name});
 const p=await inspectMemoryBackup(fresh,text,{active,now});
 ck(p.expectedRevision===ticket.expectedRevision&&p.expectedCanonical===ticket.expectedCanonical&&p.expectedSavedCanonical===ticket.expectedSavedCanonical&&p.status===ticket.status&&p.revision===ticket.revision&&p.records===ticket.records&&['eligible','identical'].includes(p.status),'Prévisualisation périmée ou restauration refusée');
 const saved=await decodeBackup(text,now());ck(active(),'Restauration interrompue');
 const db=await openLedger(name);let written,after;
 const allowed=()=>active()&&localDay(now())===state.date;
 try{
  written=await restoreBackup(db,text,{explicit:true,expectedRevision:p.expectedRevision},{active:allowed,now});
  after=await readLedger(db,now());
 }finally{db.close()}
 ck(allowed()&&backupText(written,now())===backupText(after,now())&&backupText(after,now())===backupText(saved,now()),'Restauration éventuellement terminée : relire la mémoire');
 return attachMemory(state,after,now());
}
