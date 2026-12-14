import {verifyStaged} from './verify-stage.mjs';
import {stagingPorts} from '../banc-r4p18/idb-staging.mjs';
import {setup,extension} from '../banc-r4p18/transition-fixtures.mjs';
import {planCatalogueTransition} from '../banc-r4p18/transition-plan.mjs';
import {stageCatalogueTransition} from '../banc-r4p18/stage-transition.mjs';
import {base,duration} from '../banc-r4p18/fixture-links.mjs';
const ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)},eq=(a,b)=>ok(JSON.stringify(a)===JSON.stringify(b));
async function rejects(f){let no=false;try{await f()}catch{no=true}ok(no,'Refus attendu')}
export async function runTests({factory=globalThis.indexedDB,locks=globalThis.navigator?.locks,active=()=>true,progress=()=>{}}={}){
 const checks=[];let fixtureGroups=0;
 const test=async(name,f)=>{if(!active())throw Error('Interruption');progress(name);try{await f();ok(active());checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 async function scenario(choice='reconfirm',stage=true){const f=await setup(),nextSources=await extension(f),review=await f.e.reviewTransition(nextSources),options={mode:'simulation',source:f.e,review,nextSources,decisions:[{key:f.key,choice,reason:'Essai fictif'}],confirmed:true,at:base+duration+3000};const plan=await planCatalogueTransition(options),id=crypto.randomUUID(),ports=stagingPorts({factory,locks,id});fixtureGroups++;let receipt=null;if(stage){const j=await ports.openJournal('create');try{receipt=await stageCatalogueTransition({mode:'simulation',id,plan,options,journal:j,exclusive:ports.exclusive,createPairExclusive:ports.createPairExclusive,active})}finally{j.close()}}return {f,ports,args:{mode:'simulation',id,receipt,plan,options,ports,active}}}
 async function alter(open,fn){const p=await open('existing');try{const s=await p.read(),n=fn(s);ok(await p.cas(s,n));return n}finally{p.close()}}
 async function read(open){const p=await open('existing');try{return await p.read()}finally{p.close()}}
 try{
 await test('Réouverture et preuve indépendante, aucune écriture',async()=>{const x=await scenario(),before=await Promise.all([read(x.ports.openJournal),read(x.ports.openRegistry),read(x.ports.openAnchor),x.f.registryPort.read()]);const a=await verifyStaged(x.args),b=await verifyStaged(x.args);eq(a,b);eq(a.linkCount,1);eq(a.activationAuthorized,false);eq(a.phaseAttributionAuthorized,false);eq(a.learningEligible,false);eq(await Promise.all([read(x.ports.openJournal),read(x.ports.openRegistry),read(x.ports.openAnchor),x.f.registryPort.read()]),before)});
 await test('Destination sans reconfirmation : zéro lien',async()=>{const x=await scenario('leave-unlinked');eq((await verifyStaged(x.args)).linkCount,0)});
 await test('Reçu indépendant altéré refusé',async()=>{const x=await scenario();await rejects(()=>verifyStaged({...x.args,receipt:{...x.args.receipt,activated:true}}));await verifyStaged(x.args)});
 await test('Journal modifié : refus sans réparation',async()=>{const x=await scenario(),s=await alter(x.ports.openJournal,v=>({...v,status:'quarantined',proof:null}));await rejects(()=>verifyStaged(x.args));eq(await read(x.ports.openJournal),s)});
 await test('Ancre modifiée : refus sans réparation',async()=>{const x=await scenario(),s=await alter(x.ports.openAnchor,v=>({...v,status:'pending'}));await rejects(()=>verifyStaged(x.args));eq(await read(x.ports.openAnchor),s)});
 await test('Registre modifié : refus sans réparation',async()=>{const x=await scenario(),s=await alter(x.ports.openRegistry,v=>({...v,seal:'f'.repeat(64)}));await rejects(()=>verifyStaged(x.args));eq(await read(x.ports.openRegistry),s)});
 await test('Catalogue source modifié depuis la revue',async()=>{const x=await scenario();x.f.set(await extension(x.f));await rejects(()=>verifyStaged(x.args))});
 await test('Catalogue cible modifié depuis la revue',async()=>{const x=await scenario();const nextSources=structuredClone(x.args.options.nextSources);nextSources.files.pop();await rejects(()=>verifyStaged({...x.args,options:{...x.args.options,nextSources}}))});
 await test('Destination étrangère refusée',async()=>{const x=await scenario(),y=await scenario();await rejects(()=>verifyStaged({...x.args,ports:y.ports}));await verifyStaged(x.args);await verifyStaged(y.args)});
 await test('Destination absente : aucune création',async()=>{const x=await scenario(),y=await scenario('reconfirm',false);const receipt={...x.args.receipt,id:y.args.id,names:y.ports.names};let attempted=false;const ports={...y.ports,openJournal:intent=>{eq(intent,'existing');attempted=true;return y.ports.openJournal(intent)}};await rejects(()=>verifyStaged({...x.args,id:y.args.id,ports,receipt}));ok(attempted);const j=await y.ports.openJournal('create');eq(await j.read(),null);j.close()});
 await test('Interruption : aucune preuve utilisable',async()=>{const x=await scenario();await rejects(()=>verifyStaged({...x.args,active:()=>false}));await verifyStaged(x.args)});
 await test('Modification du registre pendant la relecture',async()=>{const x=await scenario();let calls=0;const source={...x.args.options.source,async verifyTransition(...args){const result=await x.args.options.source.verifyTransition(...args);if(++calls===3)await alter(x.ports.openRegistry,v=>({...v,seal:'e'.repeat(64)}));return result}};await rejects(()=>verifyStaged({...x.args,options:{...x.args.options,source}}));eq((await read(x.ports.openRegistry)).seal,'e'.repeat(64))});
 }catch(e){checks.push({name:'Exécution globale',ok:false,error:String(e)})}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length,expected:12,fixtureGroups,cleanup:'Bases fictives conservées ; aucune suppression automatique.'};
}
