import {inspectSelected,verifySelected} from './selected-analysis.mjs';
import {createSelection} from '../banc-r4p20/selection.mjs';
import {openSelectionPort} from '../banc-r4p20/idb-selection.mjs';
import {verifyStaged} from '../banc-r4p19/verify-stage.mjs';
import {stagingPorts} from '../banc-r4p18/idb-staging.mjs';
import {setup,extension} from '../banc-r4p18/transition-fixtures.mjs';
import {planCatalogueTransition} from '../banc-r4p18/transition-plan.mjs';
import {stageCatalogueTransition} from '../banc-r4p18/stage-transition.mjs';
import {base,duration} from '../banc-r4p18/fixture-links.mjs';
const ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)},eq=(a,b)=>ok(JSON.stringify(a)===JSON.stringify(b));
async function rejects(f){let no=false;try{await f()}catch{no=true}ok(no,'Refus attendu')}
export async function runTests({factory=globalThis.indexedDB,locks=globalThis.navigator?.locks,active=()=>true,progress=()=>{}}={}){
 const checks=[],handles=[];let fixtureGroups=0;
 const test=async(name,f)=>{if(!active())throw Error('Interruption');progress(name);try{await f();ok(active());checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 async function target(choice='reconfirm'){const f=await setup(),nextSources=await extension(f),review=await f.e.reviewTransition(nextSources),options={mode:'simulation',source:f.e,review,nextSources,decisions:[{key:f.key,choice,reason:'Essai fictif'}],confirmed:true,at:base+duration+3000};const plan=await planCatalogueTransition(options),id=crypto.randomUUID(),ports=stagingPorts({factory,locks,id});fixtureGroups++;const j=await ports.openJournal('create');let receipt;try{receipt=await stageCatalogueTransition({mode:'simulation',id,plan,options,journal:j,exclusive:ports.exclusive,createPairExclusive:ports.createPairExclusive,active})}finally{j.close()}const args={mode:'simulation',id,receipt,plan,options,ports,active};return {key:f.key,args,reviewed:await verifyStaged(args)}}
 async function selection(){const name='cyclocoach.r4.p20.fixture.selection.'+crypto.randomUUID(),exclusive=fn=>locks.request(name,{mode:'exclusive'},fn);fixtureGroups++;const open=async intent=>{const port=await openSelectionPort(factory,name,intent);handles.push(port);return {port,e:createSelection({mode:'simulation',port,exclusive})}};const x=await open('create'),zero=await x.e.initialize();return {...x,zero,open,exclusive}}
 const choose=(x,t,expected=x.zero,extra={})=>x.e.select({expected,...t,confirmed:true,reason:'Sélection fictive',...extra});
 async function selected(choice='reconfirm'){const x=await selection(),t=await target(choice),one=await choose(x,t);return {x,t,one,opts:{mode:'simulation',selectionPort:x.port,selectionExclusive:x.exclusive,expected:one,args:t.args,key:t.key,active}}}
 async function alter(open,fn){const p=await open('existing');try{const s=await p.read();ok(await p.cas(s,fn(s)))}finally{p.close()}}
 try{
 await test('Analyse globale sélectionnée, sans phase ni activation',async()=>{const {opts}=await selected(),v=await inspectSelected(opts);eq(v.phaseAttributionAuthorized,false);eq(v.learningEligible,false);eq(v.officialScore,null);eq(v.analysis.description.fitTimerSeconds,1200);eq(v.analysis.description.phaseAlignment,null);eq(await verifySelected(v,opts),v)});
 await test('Réouverture de la sélection, résultat identique',async()=>{const {x,opts}=await selected(),v=await inspectSelected(opts);x.port.close();const y=await x.open('existing');eq(await inspectSelected({...opts,selectionPort:y.port}),v)});
 await test('Aucune sélection ou aucun lien confirmé : refus',async()=>{const x=await selection(),t=await target();await rejects(()=>inspectSelected({mode:'simulation',selectionPort:x.port,selectionExclusive:x.exclusive,expected:x.zero,args:t.args,key:t.key}));const {opts}=await selected('leave-unlinked');await rejects(()=>inspectSelected(opts))});
 await test('Sélection périmée après changement de destination',async()=>{const {x,opts,one}=await selected(),u=await target();await choose(x,u,one);await rejects(()=>inspectSelected(opts))});
 await test('Ancre ou registre altéré après sélection : refus',async()=>{const a=await selected();await alter(a.t.args.ports.openAnchor,v=>({...v,status:'pending'}));await rejects(()=>inspectSelected(a.opts));const b=await selected();await alter(b.t.args.ports.openRegistry,v=>({...v,seal:'f'.repeat(64)}));await rejects(()=>inspectSelected(b.opts))});
 await test('Destination étrangère et preuve de résultat altérée refusées',async()=>{const {opts}=await selected(),u=await target(),v=await inspectSelected(opts);await rejects(()=>inspectSelected({...opts,args:u.args}));await rejects(()=>verifySelected({...v,officialScore:10},opts))});
 await test('Interruption : aucune analyse publiée',async()=>{const {opts}=await selected();await rejects(()=>inspectSelected({...opts,active:()=>false}));await inspectSelected(opts)});
 await test('Modification du registre pendant analyse : refus',async()=>{const {opts,t}=await selected();let count=0;const ports={...t.args.ports,openRegistry:async intent=>{const p=await t.args.ports.openRegistry(intent);if(++count!==2)return p;return {...p,read:async()=>{const s=await p.read();await p.cas(s,{...s,seal:'e'.repeat(64)});return s}}}};await rejects(()=>inspectSelected({...opts,args:{...t.args,ports}}))});
 }catch(e){checks.push({name:'Exécution globale',ok:false,error:String(e)})}finally{for(const p of handles)try{p.close()}catch{}}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length,expected:8,fixtureGroups,cleanup:'Bases fictives conservées ; aucune suppression automatique.'};
}
