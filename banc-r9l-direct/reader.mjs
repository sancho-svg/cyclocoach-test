// R9L: independent collection is the sole source of new FITs. No fallback to R9F or R9I.
import {openExisting} from '../banc-r8o-derive/reader.mjs';
import {readCandidate,verify,hash} from '../banc-r8f2-stockage/storage.mjs';
import {openDB,inspect,snapshot} from '../banc-r9k-storage/store.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {inspectCollection} from '../banc-r9j-collection/reader.mjs';
import {sourceIdentity,buildContext} from '../banc-r9a-contexte/context.mjs';
import {reviewContext,publicSummary,lines} from '../banc-r9d-coach/review.mjs';
const check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function requireCollection(seed,s){
 check(s?.files?.length>0&&s.head?.schema==='R9K-head-v1'&&s.head.count===s.files.length&&same(s.head.base,sourceIdentity(seed))&&same(s.head.catalog,s.catalog?.source)&&s.catalog.rows.length===s.files.length,'Collection absente, vide ou divergente');
 return s;
}
export async function previewFIT(seed,s,file,{active=()=>true}={}){
 check(active(),'Interruption');requireCollection(seed,s);
 check(file instanceof Blob&&file.size>=14&&file.size<=16*1024*1024,'FIT hors limites');
 const id=await hash(await file.arrayBuffer());check(active(),'Interruption');
 const before=s.catalog.manifest.activities.length;
 const known=s.catalog.manifest.activities.some(a=>a.primary.id===id||a.alternate?.id===id);
 if(known)return {status:'already-represented',before,after:before,added:0,persisted:false};
 const candidate=await buildCatalog(seed,[...s.files,file],{active});
 check(active()&&candidate.manifest.activities.length===before+1&&same(candidate.rows.slice(0,-1),s.catalog.rows),'Catalogue divergent');
 return {status:'candidate',before,after:before+1,added:1,persisted:false};
}
export function checkedContext(raw,s,asOf){
 check(same(raw.catalogSource,s.head.catalog)&&raw.read.primary===s.catalog.manifest.activities.length,'Calculs hors source');
 const c=buildContext(raw,raw.catalogSource,asOf),r=reviewContext(c),summary=publicSummary(r);
 check(summary.context.activities===s.catalog.manifest.activities.length&&Object.values(summary.context.permissions).every(v=>v===false),'Contexte non admissible');
 return {summary,display:lines(r)};
}
async function seedRead(){const db=await openExisting();try{const seed=await readCandidate(db);check(seed,'Archive initiale absente');return seed}finally{db.close()}}
export async function inspectDirect(asOf,options={}){
 const active=options.active??(()=>true);check(active(),'Interruption');
 const seed=await seedRead(),db=await openDB();let s;try{s=requireCollection(seed,await inspect(db,seed,options))}finally{db.close()}
 const raw=await inspectCollection(seed,s.files,options),c=checkedContext(raw,s,asOf);
 const duplicate=await previewFIT(seed,s,s.files[0],{active});check(duplicate.status==='already-represented'&&duplicate.added===0,'Doublon non refusé');
 const after=await seedRead();await verify(after,{active});check(same(sourceIdentity(after),sourceIdentity(seed)),'Archive initiale changée');
 const db2=await openDB();let last;try{last=requireCollection(after,await inspect(db2,after,{active}))}finally{db2.close()}
 check(active()&&same(last.head,s.head),'Collection changée pendant la lecture');
 return {report:{schema:'R9L-direct-context-v1',activities:c.summary.context.activities,independentFITs:s.files.length,originalArchivesVerified:true,directSource:'R8F2+R9K',legacyJournalRequired:false,combinedZipRequired:false,duplicateRefused:duplicate.added===0,verified:true,readOnly:true,activeApplicationModified:false,activationAuthorized:false,coach:c.summary},display:c.display};
}
