// Worker only. No account data or OAuth credentials. All files remain in IndexedDB or memory.
import {historyService} from '../banc-r9s-history/history.mjs';
import {openDB as live, DB_NAME as current, inspect} from '../banc-r9k-storage/store.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {DB_NAME as generations,openDB as backup,read,validate} from '../banc-r9p-generations/generations.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {identity} from './continuite/rapprochement.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const check=(x,m)=>{if(!x)throw Error(m)};
let phase='idle',ticket=null,expires=0;
const report=code=>self.postMessage({code});
const date=()=>new Date().toISOString().slice(0,10);
const progress=(i,n)=>{if(i===1||i%10===0||i===n)self.postMessage({progress:[i,n]})};
async function preflight(){
 const names=(await indexedDB.databases()).map(x=>x.name);
 check(names.includes(current),'COLLECTION');
 const seed=await readSeed(),db=await live();
 let local;
 try{local=await inspect(db,seed)}finally{db.close()}
 check(local.head&&local.files.length>0&&local.files.length<10000,'COLLECTION');
 check(local.files.reduce((n,f)=>n+f.size,0)<=64*1024*1024,'VOLUME');
 if(names.includes(generations)){
  const b=await backup();let saved;
  try{saved=await read(b)}finally{b.close()}
  if(saved){
   const old=await validate(saved);
   check(same(sourceIdentity(old.seed),sourceIdentity(seed))&&old.files.length<=local.files.length&&
    same(old.catalog.rows,local.catalog.rows.slice(0,old.files.length)),'SAUVEGARDE');
  }
 }
 return local.head;
}
async function preview(data){
 check(data.bytes instanceof ArrayBuffer&&data.bytes.byteLength<=8388608,'FIT');
 const row=await identity(data.bytes);
 check(row.raw===data.expected&&row.evidence&&row.start+row.elapsed<=Date.now(),'PREUVE');
 const file=new Blob([data.bytes],{type:'application/octet-stream'});
 const result=await historyService.preview(file,date(),{progress});
 if(!result.ticket){phase='closed';return report('DEJA-PRESENT')}
 check(result.ticket.id===row.raw&&result.report.contextVerified===true&&result.report.added===1,'PREUVE');
 ticket=result.ticket;expires=Date.now()+600000;phase='preview';
 report('PRET');
}
async function save(){
 check(ticket&&Date.now()<expires,'EXPIRE');
 const captured=ticket;ticket=null;
 await navigator.locks.request('cyclocoach-r21l-import',{ifAvailable:true},async lock=>{
  check(lock,'OCCUPE');
  check(same(captured.previous,await preflight()),'MODIFICATION');
  check(Date.now()<expires,'EXPIRE');
  phase='writing';
  const result=await historyService.import(captured,date(),{progress});
  phase='closed';
  if(result.imported?.report?.committed!==true)return report('ECRITURE-A-VERIFIER');
  if(result.imported.report.postWriteVerified!==true)return report('AJOUT-A-VERIFIER');
  if(result.backup?.status!=='verified')return report('AJOUT-SAUVEGARDE-EN-ATTENTE');
  report('AJOUT-VERIFIE');
 });
}
self.onmessage=async({data})=>{
 try{
  if(phase==='idle'&&data.type==='check'){
   phase='checking';await preflight();phase='closed';return report('INDEX-OK');
  }
  if(phase==='idle'&&data.type==='preview'){
   phase='checking';await preview(data);return;
  }
  if(phase==='preview'&&data.type==='confirm'&&data.addOne===true){
   phase='checking';await save();
  }
 }catch(e){
  const uncertain=phase==='writing';phase='closed';ticket=null;
  const known=['EXPIRE','MODIFICATION','OCCUPE','COLLECTION','PREUVE','SAUVEGARDE','VOLUME'];
  report(uncertain?'ECRITURE-A-VERIFIER':known.includes(e.message)?e.message:'CONTROLE-REFUSE');
 }
};
