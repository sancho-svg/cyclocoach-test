// R4-P19: read-only verification of a staged fixture. No activation or repair.
import {fingerprint,createAssociationCatalog} from '../banc-r4p18/association.mjs';
import {createDurableLinks} from '../banc-r4p18/durable-links.mjs';
import {verifyTransitionPlan} from '../banc-r4p18/transition-plan.mjs';
const check=(x,m)=>{if(!x)throw Error(m)},copy=structuredClone;
const eq=async(a,b)=>await fingerprint(a)===await fingerprint(b);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export async function verifyStaged({mode,id,receipt,plan,options,ports,active=()=>true}){
 check(mode==='simulation'&&typeof id==='string'&&uuid.test(id)&&ports?.names?.registry==='cyclocoach.r4.p17.fixture.registry.'+id&&ports?.names?.anchor==='cyclocoach.r4.p17.fixture.anchor.'+id&&ports?.journalName==='cyclocoach.r4.p17.fixture.journal.'+id,'Contexte fictif requis');
 const expected=copy(receipt),p=copy(plan),o={...options,nextSources:copy(options.nextSources),review:copy(options.review),decisions:copy(options.decisions)};
 const guard=()=>check(active(),'Interruption');
 return ports.exclusive(async()=>{
  guard();const v=await verifyTransitionPlan(p,o),c=await createAssociationCatalog({mode,...o.nextSources});
  const prefix={schema:'R4-P17-v1',mode,id,names:ports.names,planHash:v.planHash,status:'staged',activated:false};
  const a=expected?.proof?.anchor;
  check(a?.catalogHead===c.head&&a?.token?.revision===v.actions.length&&await eq(expected,{...prefix,proof:{anchor:a,decisionCount:v.decisions.length,linkCount:v.actions.length}}),'Reçu indépendant incompatible');
  let j,r,t;
  try{
   guard();j=await ports.openJournal('existing');check(j.name===ports.journalName&&await eq(await j.read(),expected),'Journal divergent');
   r=await ports.openRegistry('existing');t=await ports.openAnchor('existing');check(r.name===ports.names.registry&&t.name===ports.names.anchor,'Ports étrangers');
   const evidence=await ports.pairExclusive(async()=>{
    guard();const anchor={schema:'R4-P14-v1',catalogHead:c.head,status:'ready',token:a.token};
    check(await eq(await t.read(),anchor),'Ancre cible divergente');
    const engine=createDurableLinks({mode,catalog:c,port:r});const x=await engine.verify(a.token);
    check(x.links.length===v.actions.length&&await eq(x.archive.events.map(e=>e.action),v.actions),'Actions cibles divergentes');
    guard();await verifyTransitionPlan(v,o);guard();
    check(await eq(await j.read(),expected)&&await eq(await t.read(),anchor)&&await eq((await engine.verify(a.token)).archive,x.archive),'Modification pendant la vérification');
    return {schema:'R4-P19-v1',mode,id,planHash:v.planHash,anchor:a,linkCount:x.links.length,scope:'checked-snapshot-only',activationAuthorized:false,phaseAttributionAuthorized:false,learningEligible:false};
   });
   guard();const proofHash=await fingerprint(evidence);guard();return {...evidence,proofHash};
  }finally{for(const port of [j,r,t])try{port?.close()}catch{}}
 });
}
