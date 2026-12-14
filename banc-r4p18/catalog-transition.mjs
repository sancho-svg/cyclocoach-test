// R4-P4: read-only catalogue transition assessment. No migration or writes.
import {createLinkRegistry} from './registry.mjs';
import {fingerprint} from './association.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
export async function inspectCatalogTransition({mode,oldCatalog,newCatalog,oldRegistryArchive,trustedRegistryHead}){
 check(mode==='simulation','Transition fictive requise');
 const prior=await createLinkRegistry(oldCatalog,{mode,archive:oldRegistryArchive,trustedHead:trustedRegistryHead}),old=oldCatalog.view(),next=newCatalog.view();
 const changed=[],added=[],retained=[],links=[];
 for(const [type,oldRows,newRows,key] of [['session',old.sessions,next.sessions,'sessionId'],['file',old.files,next.files,'sha256']]){
  const indexed=new Map(newRows.map(x=>[x[key],x]));const before=new Map(oldRows.map(x=>[x[key],x]));
  for(const a of oldRows){const b=indexed.get(a[key]);let reason=null;
   if(!b)reason='missing';else if(type==='session'&&await fingerprint(a)!==await fingerprint(b))reason='session-changed';else if(type==='file'&&(a.metadataHash!==b.metadataHash||a.aliases.some(x=>!b.aliases.includes(x))))reason='file-metadata-or-alias-changed';
   (reason?changed:retained).push({type,id:a[key],...(reason?{reason}:{})});
  }
  for(const b of newRows)if(!before.has(b[key]))added.push({type,id:b[key]});
 }
 const oldAlias=new Map(old.files.flatMap(f=>f.aliases.map(a=>[a,f.sha256])));
 for(const f of next.files)for(const a of f.aliases)if(oldAlias.has(a)&&oldAlias.get(a)!==f.sha256)changed.push({type:'file-alias',id:a,reason:'alias-reassigned'});
 for(const l of prior.links()){
  const candidate=newCatalog.candidate(l.key);let status='retained-for-review';
  if(!candidate||await fingerprint(l.binding)!==await fingerprint(candidate.binding))status='binding-unavailable';
  else if(l.status!==candidate.status)status='ambiguity-changed';
  links.push({key:l.key,binding:l.binding,status});
 }
 const status=changed.length||links.some(x=>x.status==='binding-unavailable')?'blocked':links.some(x=>x.status==='ambiguity-changed')?'review-required':'extension-review';
 const body={schema:'R4-P4-v1',mode,oldCatalogHead:oldCatalog.head,newCatalogHead:newCatalog.head,oldRegistryHead:prior.head,status,changed,added,retained,links,automaticMigration:false,activated:false};
 return {...body,reviewHash:await fingerprint(body)};
}
