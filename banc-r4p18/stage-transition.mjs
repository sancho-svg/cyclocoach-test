// R4-P17: isolated staging, with a durable intent port contract and no active-pointer writes.
import {verifyTransitionPlan} from './transition-plan.mjs';
import {connectCatalogue} from './integrated-catalog.mjs';
import {fingerprint} from './association.mjs';
const check=(x,m)=>{if(!x)throw Error(m)},copy=structuredClone;
const eq=async(a,b)=>await fingerprint(a)===await fingerprint(b);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export async function stageCatalogueTransition({mode,id,plan,options,journal,exclusive,createPairExclusive,active=()=>true}){
 check(mode==='simulation'&&typeof id==='string'&&uuid.test(id)&&typeof exclusive==='function'&&typeof createPairExclusive==='function'&&typeof journal?.cas==='function'&&typeof journal?.read==='function','Destination fictive exclusive requise');
 const candidate=copy(plan),reviewOptions={...options,nextSources:copy(options.nextSources),review:copy(options.review),decisions:copy(options.decisions)};
 const guard=()=>check(active(),'Interruption');
 return exclusive(async()=>{
  guard();check(await journal.read()===null,'Journal déjà utilisé');const verified=await verifyTransitionPlan(candidate,reviewOptions);
  const names={registry:'cyclocoach.r4.p17.fixture.registry.'+id,anchor:'cyclocoach.r4.p17.fixture.anchor.'+id};
  const pending={schema:'R4-P17-v1',mode,id,names,planHash:verified.planHash,status:'pending',proof:null,activated:false};
  guard();check(await journal.cas(null,pending)===true,'Intention non confirmée');
  let pair;
  try{
   guard();pair=await createPairExclusive(copy(names));guard();
   check(pair?.registryPort!==pair?.anchorPort&&pair?.registryPort?.name===names.registry&&pair?.anchorPort?.name===names.anchor&&typeof pair.exclusive==='function','Ports étrangers');
   check(await pair.registryPort.read()===null&&await pair.anchorPort.read()===null,'Destination occupée');
   guard();const e=await connectCatalogue({mode,readSources:async()=>copy(reviewOptions.nextSources),registryPort:pair.registryPort,anchorPort:pair.anchorPort,exclusive:pair.exclusive});
   check(e.catalogHead===verified.newCatalogHead,'Catalogue cible divergent');
   guard();let token=await e.initialize();for(const a of verified.actions){guard();token=await e.append(a,token)}
   const anchor=await e.readAnchor();check(await eq(anchor.token,token)&&anchor.catalogHead===verified.newCatalogHead,'Preuve cible divergente');
   // Revalidate the original immediately before staging receipt. This is snapshot evidence only.
   guard();await verifyTransitionPlan(verified,reviewOptions);guard();
   const ready={...pending,status:'staged',proof:{anchor,decisionCount:verified.decisions.length,linkCount:verified.actions.length}};
   check(await journal.cas(pending,ready)===true,'Finalisation non confirmée');return copy(ready);
  }catch(e){try{if(await eq(await journal.read(),pending))await journal.cas(pending,{...pending,status:'quarantined'})}catch{}throw e}
  finally{for(const p of [pair?.registryPort,pair?.anchorPort])try{p?.close?.()}catch{}}
 });
}
// Crash recovery deliberately never activates or adopts pending writes.
export async function quarantinePendingTransition({mode,journal,exclusive}){
 check(mode==='simulation'&&typeof exclusive==='function','Simulation requise');
 return exclusive(async()=>{const p=copy(await journal.read());check(p?.schema==='R4-P17-v1'&&p.mode===mode&&p.status==='pending'&&p.activated===false&&p.proof===null&&typeof p.id==='string'&&uuid.test(p.id)&&/^[a-f0-9]{64}$/.test(p.planHash)&&p.names?.registry==='cyclocoach.r4.p17.fixture.registry.'+p.id&&p.names?.anchor==='cyclocoach.r4.p17.fixture.anchor.'+p.id,'Aucune intention admissible');const q={...p,status:'quarantined'};check(await journal.cas(p,q)===true,'Quarantaine non confirmée');return q});
}
