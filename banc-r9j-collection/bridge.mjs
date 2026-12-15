import {sources,openJournal,inspectJournal,snapshot} from '../banc-r9i-journal/store.mjs';
import {validateGeneration} from '../banc-r9f-generation/store.mjs';
import {sourceIdentity,buildContext} from '../banc-r9a-contexte/context.mjs';
import {inspectContext} from '../banc-r9a-contexte/bridge.mjs';
import {publicSummary,reviewContext,lines} from '../banc-r9d-coach/review.mjs';
import {inspectCollection} from './reader.mjs';
const check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function equalContexts(a,b){
 return a.anchor===b.anchor&&a.asOf===b.asOf&&a.ageDays===b.ageDays&&same(a.periods,b.periods)&&same(a.evidence,b.evidence)&&same(a.permissions,b.permissions)&&a.readOnly&&b.readOnly;
}
export async function compareCollection(seed,files,reference,asOf,options={}){
 const active=options.active??(()=>true);check(active(),'Interruption');
 const raw=await inspectCollection(seed,files,options);const c=buildContext(raw,raw.catalogSource,asOf);
 const ref=await inspectContext(reference,asOf,options);
 check(active()&&equalContexts(c,ref),'Les calculs divergent');
 const review=reviewContext(c),summary=publicSummary(review);
 return {report:{schema:'R9J-collection-audit-v1',activities:summary.context.activities,independentFITs:files.length,originalArchivesVerified:true,fullContextEqual:true,combinedZipRequiredForNewReader:false,readOnly:true,activeApplicationModified:false,activationAuthorized:false,coach:summary},display:lines(review)};
}
export async function inspectStoredCollection(asOf,options={}){
 const active=options.active??(()=>true),{seed,generation}=await sources();await validateGeneration(seed,generation,{active});
 const db=await openJournal();let j;try{j=await inspectJournal(db,seed,{active})}finally{db.close()}
 check(j.sequence>=1&&same(j.deltas[0].expected,sourceIdentity(generation.candidate)),'Premier ajout divergent');
 const r=await compareCollection(seed,j.deltas.map(d=>d.fit),j.candidate,asOf,options);
 const db2=await openJournal();let s;try{s=await snapshot(db2)}finally{db2.close()}
 check(active()&&same(s.head,{sequence:j.sequence,source:[...sourceIdentity(j.candidate)]}),'Journal changé');
 return {report:{...r.report,journalSequence:j.sequence,sourceR9I:true},display:r.display};
}
