// R9G: exact append audit and full read-only coach context, no implicit fallback.
import {validateGeneration,DB_NAME,read} from '../banc-r9f-generation/store.mjs';
import {openExisting} from '../banc-r8o-derive/reader.mjs';
import {readCandidate,hash,verify} from '../banc-r8f2-stockage/storage.mjs';
import {directory,extract} from '../banc-r8b-sources/zip.mjs';
import {appendStored,prepareSingleFIT} from '../banc-r9b2-fit/single.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {inspectCoach,publicSummary,lines} from '../banc-r9d-coach/review.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
export async function auditAppend(base,g,options={}){
 const active=options.active??(()=>true),guard=()=>check(active(),'Interruption');
 guard();check(g!==null&&g!==undefined,'Génération R9F absente');
 const r=await validateGeneration(base,g,{active});guard();
 const old=new Set(JSON.parse(base.index).activities.map(x=>x.id)),added=JSON.parse(g.candidate.index).activities.filter(x=>!old.has(x.id));
 check(added.length===1,'Ajout non unique');
 const id=added[0].id,name='r9-import/'+id+'.fit',raw=await g.candidate.zip.arrayBuffer();guard();
 const entries=directory(raw),entry=entries.at(-1);check(entry?.name===name&&!entry.directory&&entry.method===0,'Entrée FIT ajoutée absente');
 const bytes=await extract(raw,entry,{active});guard();checkEnvelope(bytes.buffer);
 check(await hash(bytes.buffer)===id,'Original FIT ajouté divergent');guard();
 const original=await base.zip.arrayBuffer();guard();
 const expected=appendStored(original,name,bytes);
 check(await hash(expected)===g.candidate.zipHash,'ZIP non identique à un ajout strict');guard();
 const duplicate=await prepareSingleFIT(g.candidate,new Blob([bytes]),options.asOf??'2000-01-01',{active});guard();
 check(duplicate.status==='already-represented'&&duplicate.added===0&&!duplicate.persisted,'Doublon non refusé');
 return {schema:'R9G-append-audit-v1',before:r.before,after:r.after,added:r.added,unchanged:r.unchanged,byKind:r.byKind,originalPreserved:true,exactZipAppendVerified:true,duplicateRefused:true,activeApplicationModified:false,activationAuthorized:false};
}
export function openExistingGeneration(name=DB_NAME){
 check(name===DB_NAME||name.startsWith(DB_NAME+'-fixture-'),'Base interdite');
 return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;
 r.onupgradeneeded=()=>{failed=true;r.transaction.abort();no(Error('Base R9F absente'));};
 r.onblocked=()=>{failed=true;no(Error('Base occupée'));};
 r.onerror=()=>no(Error('Lecture R9F impossible'));
 r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)};
 });
}
export async function inspectGeneration(base,g,asOf,options={}){
 const active=options.active??(()=>true),guard=()=>check(active(),'Interruption');
 const append=await auditAppend(base,g,{...options,asOf});guard();
 const coach=await inspectCoach(g.candidate,asOf,options);guard();
 const summary=publicSummary(coach);
 check(summary.context.activities===append.after&&summary.context.readOnly===true&&Object.values(summary.context.permissions).every(v=>v===false),'Contexte divergent');
 await verify(base,{active});guard();await verify(g.candidate,{active});guard();
 return {report:{schema:'R9G-verified-context-v1',append,coach:summary,readOnly:true,activeApplicationModified:false,activationAuthorized:false},display:lines(coach)};
}
async function initial(){const db=await openExisting();try{const b=await readCandidate(db);check(b,'Archive R8F2 absente');return b}finally{db.close()}}
async function saved(){const db=await openExistingGeneration();try{const g=await read(db);check(g,'Génération R9F absente');return g}finally{db.close()}}
export async function inspectStoredGeneration(asOf,options={}){
 const active=options.active??(()=>true);check(active(),'Interruption');
 const b=await initial(),g=await saved(),r=await inspectGeneration(b,g,asOf,options);
 check(active(),'Interruption');
 const b2=await initial(),g2=await saved();
 for(const k of ['jsonHash','zipHash','indexHash'])check(b2[k]===b[k]&&g2.candidate[k]===g.candidate[k],'Source changée pendant la lecture');
 check(JSON.stringify(g2.baseSource)===JSON.stringify(g.baseSource)&&JSON.stringify(g2.summary)===JSON.stringify(g.summary),'Génération changée');
 check(active(),'Interruption');
 return {report:{...r.report,source:'R9F-stored-generation',persistedGenerationRead:true,reopened:true,verified:true},display:r.display};
}
