// R10Y: attach private observation ledger to the context; explicit correction/removal only.
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {openLedger,readLedger,saveTrial,validateLedger,backupText,REAL,PREFIX} from '../banc-r10w-solutions/ledger.mjs';
import {validateTrials,solutionPreview} from '../banc-r10w-solutions/solutions.mjs';
import {previewCoach} from './sport.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
const copy=x=>JSON.parse(JSON.stringify(x));
export function attachMemory(state,ledger,now){
 ck(state?.date===localDay(now)&&state.report?.verified===true&&state.report.journalReadVerified===true&&state.report.privateValuesExported===false,'Contexte non vérifié');
 validateLedger(ledger,now);
 return {...state,memory:copy(ledger),report:{...state.report,solutionsReadVerified:true,solutionRecords:ledger.records.length,solutionRevision:ledger.revision,solutionValuesExported:false,solutionPilotOnly:true,activePrescription:false}};
}
export async function inspectMemory(state,{active=()=>true,now=()=>Date.now(),name=REAL}={}){
 ck(active(),'Lecture interrompue');const at=now(),db=await openLedger(name);let ledger;
 try{ledger=await readLedger(db,at)}finally{db.close()}
 ck(active()&&localDay(at)===localDay(now()),'Lecture interrompue ou date changée');
 return attachMemory(state,ledger,now());
}
export function memoryPreview(state,input,terrain,now){
 ck(state?.date===localDay(now)&&state.report?.solutionsReadVerified===true,'Mémoire à relire');
 validateLedger(state.memory,now);
 const p=previewCoach(state.trend,state.journal,now,input);
 // No comparison or alternative when environment is unverified. The base safety decision remains intact.
 const result=['road','indoor'].includes(input.environment)?solutionPreview(p,{environment:input.environment,goal:input.goal,terrain},state.memory.records,state.date):null;
 return {preview:p,memory:result,privateValuesExported:false,activePrescription:false};
}
export function changeTrial(l,cmd,now){
 validateLedger(l,now);
 ck(cmd?.explicit===true&&cmd.expectedRevision===l.revision&&['correct','remove'].includes(cmd.action)&&typeof cmd.id==='string','Commande de correction refusée');
 const old=l.records.find(r=>r.id===cmd.id);ck(old,'Observation introuvable');
 let records;
 if(cmd.action==='remove'){ck(Object.keys(cmd).sort().join('|')==='action|expectedRevision|explicit|id','Suppression invalide');records=l.records.filter(r=>r.id!==old.id)}
 else{
  ck(Object.keys(cmd).sort().join('|')==='action|expectedRevision|explicit|id|outcome|quality','Correction invalide');
  const corrected={...copy(old),outcome:cmd.outcome,quality:cmd.quality};validateTrials([corrected],localDay(now));
  if(old.outcome===corrected.outcome&&old.quality===corrected.quality)return l;
  records=l.records.map(r=>r.id===old.id?corrected:r);
 }
 ck(l.revision<Number.MAX_SAFE_INTEGER,'Révision saturée');
 return validateLedger({...l,revision:l.revision+1,records:copy(records)},now);
}
export function reviseTrial(db,cmd,{active=()=>true,now=()=>Date.now()}={}){
 ck(db.name===REAL||/^cyclocoach-r10x-fixture-[A-Za-z0-9_-]{1,100}$/.test(db.name),'Base interdite');
 const command=copy(cmd);
 return new Promise((ok,no)=>{
 const tx=db.transaction('ledger','readwrite'),st=tx.objectStore('ledger'),r=st.get('head');let result;
 tx.oncomplete=()=>ok(result);tx.onabort=tx.onerror=()=>no(Error('Correction refusée ou annulée'));
 r.onsuccess=()=>{try{if(!active()){tx.abort();return}
 const at=now();const old=r.result??{schema:'R10X-solutions-ledger-v1',revision:0,records:[]};result=changeTrial(old,command,at);
 if(!active()){tx.abort();return}if(result!==old)st.put(result,'head');
 }catch{try{tx.abort()}catch{}}};
 });
}
export async function writeMemory(state,cmd,{active=()=>true,now=()=>Date.now(),name=REAL}={}){
 const at=now();ck(active()&&state?.date===localDay(at)&&state.report?.solutionsReadVerified===true&&cmd.explicit===true&&cmd.expectedRevision===state.memory.revision,'Action non confirmée ou mémoire périmée');
 const db=await openLedger(name);let result,after;
 const allowed=()=>active()&&localDay(now())===state.date;
 try{
  result=cmd.action==='add'?await saveTrial(db,{record:cmd.record,explicit:true,expectedRevision:cmd.expectedRevision},{active:allowed,now}):await reviseTrial(db,cmd,{active:allowed,now});
  after=await readLedger(db,now());
 }finally{db.close()}
 ck(allowed()&&backupText(result,now())===backupText(after,now()),'Écriture éventuellement terminée : relire la mémoire');
 return attachMemory(state,after,now());
}
