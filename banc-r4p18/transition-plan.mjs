// R4-P16: explicit, read-only transition plan. Prior confirmations are never copied implicitly.
import {createAssociationCatalog,fingerprint} from './association.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===k.slice().sort().join(',');
const copy=structuredClone,eq=async(a,b)=>await fingerprint(a)===await fingerprint(b);
export async function planCatalogueTransition({mode,source,review,nextSources,decisions,confirmed,at}){
 check(mode==='simulation'&&confirmed===true&&Number.isSafeInteger(at)&&at>=0&&at<=4102444800000,'Confirmation datée requise');
 const s=copy(nextSources),d=copy(decisions),v=await source.verifyTransition(copy(review),s);
 check(v.review.status!=='blocked','Transition bloquée : aucune création');
 const next=await createAssociationCatalog({mode,...s});
 check(Array.isArray(d)&&d.length===v.review.links.length,'Décision requise pour chaque lien actif');
 const keys=new Set(),actions=[],resolved=[];
 for(const row of d){
  check(exact(row,['key','choice','reason'])&&!keys.has(row.key)&&['reconfirm','leave-unlinked'].includes(row.choice)&&typeof row.reason==='string'&&row.reason.trim().length>0&&row.reason.length<=300,'Décision invalide ou dupliquée');
  const previous=v.review.links.find(x=>x.key===row.key);check(previous,'Lien étranger');keys.add(row.key);
  if(row.choice==='reconfirm'){const c=next.candidate(row.key);check(c&&await eq(c.binding,previous.binding),'Association indisponible');actions.push({type:'link',key:row.key,at,reason:row.reason,confirmed:true})}
  resolved.push({key:row.key,choice:row.choice,reason:row.reason,previousStatus:previous.status});
 }
 resolved.sort((a,b)=>a.key.localeCompare(b.key));actions.sort((a,b)=>a.key.localeCompare(b.key));
 // Recheck review after constructing the plan; no writes in source or destination.
 check(await eq(v,await source.verifyTransition(v,s)),'Revue modifiée');
 const body={schema:'R4-P16-v1',mode,previousAnchor:v.anchor,reviewHash:v.proofHash,newCatalogHead:next.head,decisions:resolved,actions,at,automaticMigration:false,activationAuthorized:false};
 return {...body,planHash:await fingerprint(body)};
}
export async function verifyTransitionPlan(plan,options){const old=copy(plan),fresh=await planCatalogueTransition(options);check(await eq(old,fresh),'Plan périmé ou altéré');return fresh}
