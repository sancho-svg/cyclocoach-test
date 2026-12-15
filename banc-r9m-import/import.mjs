// R9M: preview bound to exact source; single FIT append, no implicit activation.
import {openExisting} from '../banc-r8o-derive/reader.mjs';
import {readCandidate,verify,hash} from '../banc-r8f2-stockage/storage.mjs';
import {DB_NAME,PREFIX,openDB,inspect,snapshot} from '../banc-r9k-storage/store.mjs';
import {requireCollection,previewFIT,inspectDirect} from '../banc-r9l-direct/reader.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {inspectCollection} from '../banc-r9j-collection/reader.mjs';
import {sourceIdentity,buildContext} from '../banc-r9a-contexte/context.mjs';
const check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function readSeed(){const db=await openExisting();try{const b=await readCandidate(db);check(b,'Archive initiale absente');return b}finally{db.close()}}
export async function prepare(seed,s,file,{active=()=>true}={}){
 check(active(),'Interruption');requireCollection(seed,s);
 const r=await previewFIT(seed,s,file,{active});
 if(r.status!=='candidate')return {report:r,ticket:null};
 const catalog=await buildCatalog(seed,[...s.files,file],{active});
 check(active()&&catalog.rows.length===s.files.length+1&&same(catalog.rows.slice(0,-1),s.catalog.rows),'Catalogue divergent');
 return {report:r,ticket:{schema:'R9M-ticket-v1',base:[...sourceIdentity(seed)],previous:s.head,expected:{schema:'R9K-head-v1',base:[...sourceIdentity(seed)],catalog:[...catalog.source],count:s.files.length+1},file,id:catalog.rows.at(-1).id}};
}
export async function verifyTicket(seed,s,t,{active=()=>true}={}){
 check(active(),'Interruption');requireCollection(seed,s);
 check(t?.schema==='R9M-ticket-v1'&&same(t.base,sourceIdentity(seed))&&same(t.previous,s.head),'Prévisualisation périmée');
 const r=await prepare(seed,s,t.file,{active});check(r.ticket&&same(t.expected,r.ticket.expected)&&t.id===r.ticket.id&&active(),'Prévisualisation divergente');return r;
}
export async function commit(db,seed,t,{active=()=>true,abortForTest=false}={}){
 check(db.name===DB_NAME||db.name.startsWith(PREFIX),'Base interdite');
 check(!abortForTest||db.name.startsWith(PREFIX),'Annulation forcée interdite');
 const old=await inspect(db,seed,{active});await verifyTicket(seed,old,t,{active});
 check(t.expected.count<=10000&&active(),'Capacité ou interruption');
 await new Promise((ok,no)=>{const tx=db.transaction('fits','readwrite'),s=tx.objectStore('fits'),h=s.get('head'),c=s.count(),abort=()=>{try{tx.abort()}catch{}},timer=setInterval(()=>{if(!active())abort()},25);
 tx.oncomplete=()=>{clearInterval(timer);ok()};tx.onabort=()=>{clearInterval(timer);no(Error('Transaction refusée ou annulée'))};
 c.onsuccess=()=>{try{if(!active()||!same(h.result,t.previous)||c.result!==old.files.length+1){abort();return}
 const w=s.add(t.file,t.expected.count);w.onsuccess=()=>{if(abortForTest||!active())abort();else s.put(t.expected,'head')};
 }catch{abort()}};
 });return {committed:true,count:t.expected.count};
}
export async function prepareStored(file,asOf,options={}){
 const active=options.active??(()=>true),seed=await readSeed(),db=await openDB();let s;try{s=await inspect(db,seed,{active})}finally{db.close()}
 const r=await prepare(seed,s,file,{active});
 if(!r.ticket)return r;
 // Verify the complete sports context, including dates, before enabling the write.
 const raw=await inspectCollection(seed,[...s.files,file],options);
 const ctx=buildContext(raw,raw.catalogSource,asOf);
 check(active()&&same(raw.catalogSource,r.ticket.expected.catalog)&&Object.values(ctx.permissions).every(v=>v===false),'Contexte candidat divergent');
 return {...r,report:{...r.report,contextVerified:true},ticket:r.ticket};
}
export async function commitStored(t,asOf,options={}){
 const active=options.active??(()=>true),seed=await readSeed(),db=await openDB();let written;
 try{written=await commit(db,seed,t,{active})}finally{db.close()}
 // Do not report a completed transaction as rolled back if the follow-up read fails.
 try{const r=await inspectDirect(asOf,options);const again=await openDB();let s;try{s=await inspect(again,seed,{active})}finally{again.close()}
 check(active()&&same(s.head,t.expected)&&r.report.independentFITs===written.count,'Collection changée après écriture');
 return {report:{...r.report,committed:true,reopened:true,postWriteVerified:true},display:r.display};
 }catch{return {report:{schema:'R9M-write-review-v1',committed:true,postWriteVerified:false,reviewRequired:true},display:'Écriture achevée. Relire le contexte avant de continuer.'};}
}
export async function verifyStored(asOf,options={}){
 const active=options.active??(()=>true),r=await inspectDirect(asOf,options);
 const seed=await readSeed(),db=await openDB();let s;try{s=await inspect(db,seed,{active})}finally{db.close()}
 const p=await prepare(seed,s,s.files[0],{active});
 check(active()&&p.ticket===null&&p.report.status==='already-represented'&&p.report.after===r.report.activities,'Contrôle du doublon divergent');
 return {report:{...r.report,schema:'R9M-import-context-v1',duplicatePreview:p.report,duplicateWriteEnabled:false,independentFITImportReady:true,activeApplicationModified:false,activationAuthorized:false},display:r.display};
}
