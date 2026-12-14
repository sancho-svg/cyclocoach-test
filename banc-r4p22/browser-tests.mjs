import {makePacket,encodeSources,reopenAnalysis} from './restart.mjs';
import {openPacketPort} from './idb-packet.mjs';
import {createSelection} from '../banc-r4p20/selection.mjs';
import {openSelectionPort} from '../banc-r4p20/idb-selection.mjs';
import {verifyStaged} from '../banc-r4p19/verify-stage.mjs';
import {stagingPorts} from '../banc-r4p18/idb-staging.mjs';
import {connectCatalogue} from '../banc-r4p18/integrated-catalog.mjs';
import {setup,extension} from '../banc-r4p18/transition-fixtures.mjs';
import {planCatalogueTransition} from '../banc-r4p18/transition-plan.mjs';
import {stageCatalogueTransition} from '../banc-r4p18/stage-transition.mjs';
import {base,duration} from '../banc-r4p18/fixture-links.mjs';
const ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)},eq=(a,b)=>ok(JSON.stringify(a)===JSON.stringify(b));
async function rejects(f){let no=false;try{await f()}catch{no=true}ok(no,'Refus attendu')}
export async function runTests({factory=globalThis.indexedDB,locks=globalThis.navigator?.locks,active=()=>true,progress=()=>{}}={}){
 const checks=[];let fixtureGroups=0;
 const test=async(name,f)=>{ok(active());progress(name);try{await f();ok(active());checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 const mode='simulation',ports=id=>stagingPorts({factory,locks,id}),uuid=()=>crypto.randomUUID();
 async function scenario(){const f=await setup(),sourceId=uuid(),targetId=uuid(),selectionId=uuid(),packetId=uuid(),name='cyclocoach.r4.p20.fixture.selection.'+selectionId,pname='cyclocoach.r4.p22.fixture.packet.'+packetId,sp=ports(sourceId),tp=ports(targetId),inputs=f.get();fixtureGroups++;let r,a,j,s,p;
 try{const pair=await sp.createPairExclusive(sp.names);r=pair.registryPort;a=pair.anchorPort;const source=await connectCatalogue({mode,readSources:async()=>structuredClone(inputs),registryPort:r,anchorPort:a,exclusive:sp.pairExclusive});const zero=await source.initialize();await source.append(f.action(),zero);
 const nextSources=await extension(f),review=await source.reviewTransition(nextSources),decisions=[{key:f.key,choice:'reconfirm',reason:'Essai fictif'}],at=base+duration+3000,options={mode,source,review,nextSources,decisions,at,confirmed:true};const plan=await planCatalogueTransition(options);j=await tp.openJournal('create');const receipt=await stageCatalogueTransition({mode,id:targetId,plan,options,journal:j,exclusive:tp.exclusive,createPairExclusive:tp.createPairExclusive,active});const args={mode,id:targetId,receipt,plan,options,ports:tp,active};const reviewed=await verifyStaged(args);s=await openSelectionPort(factory,name,'create');const e=createSelection({mode,port:s,exclusive:fn=>locks.request(name,{mode:'exclusive'},fn)}),z=await e.initialize(),selectionToken=await e.select({expected:z,reviewed,args,confirmed:true,reason:'Essai fictif'});const packet=await makePacket({sourceId,targetId,selectionId,source:encodeSources(inputs),next:encodeSources(nextSources),review,decisions,at,plan,receipt,selectionToken,key:f.key});p=await openPacketPort(factory,pname,'create');ok(await p.cas(null,packet));return {pname,seal:packet.seal,sourceId,targetId,name};
 }finally{for(const x of [r,a,j,s,p])try{x?.close()}catch{}}}
 async function read(x){const p=await openPacketPort(factory,x.pname,'existing');try{return await p.read()}finally{p.close()}}
 const run=async(x,extra={})=>reopenAnalysis({factory,locks,packet:await read(x),expectedSeal:x.seal,active,...extra});
 async function alter(open,fn){const p=await open('existing');try{const s=await p.read();ok(await p.cas(s,fn(s)))}finally{p.close()}}
 try{
 await test('Reconstruction intégrale à partir des bases rouvertes',async()=>{const x=await scenario(),v=await run(x);eq(v.analysis.description.fitTimerSeconds,1200);eq(v.officialScore,null);eq(v.phaseAttributionAuthorized,false);eq(v.learningEligible,false);eq(v.activated,false);eq(await run(x),v)});
 await test('Ancre indépendante absente ou étrangère refusée',async()=>{const x=await scenario();await rejects(()=>run(x,{expectedSeal:null}));await rejects(()=>run(x,{expectedSeal:'f'.repeat(64)}));await run(x)});
 await test('Octets FIT persistés modifiés : refus',async()=>{const x=await scenario(),p=await read(x);p.next.files[0].bytes[0]^=1;await rejects(()=>run(x,{packet:p}));await run(x)});
 await test('Source persistante modifiée : refus',async()=>{const x=await scenario();await alter(ports(x.sourceId).openRegistry,s=>({...s,seal:'e'.repeat(64)}));await rejects(()=>run(x))});
 await test('Destination persistante modifiée : refus',async()=>{const x=await scenario();await alter(ports(x.targetId).openAnchor,s=>({...s,status:'pending'}));await rejects(()=>run(x))});
 await test('Sélection persistante modifiée : refus',async()=>{const x=await scenario();await alter(i=>openSelectionPort(factory,x.name,i),s=>({...s,seal:'f'.repeat(64)}));await rejects(()=>run(x))});
 await test('Lecture interrompue : aucun résultat',async()=>{const x=await scenario();await rejects(()=>run(x,{active:()=>false}));await run(x)});
 await test('Base source absente : ouverture sans création',async()=>{const x=await scenario(),p=await read(x),{schema,mode,seal,...body}=p,id=uuid(),n=await makePacket({...body,sourceId:id});await rejects(()=>run(x,{packet:n,expectedSeal:n.seal}));const r=await ports(id).openRegistry('create');eq(await r.read(),null);r.close()});
 await test('Deux relectures concurrentes : résultats identiques',async()=>{const x=await scenario(),[a,b]=await Promise.all([run(x),run(x)]);eq(a,b)});
 await test('Contexte sauvegardé intact après analyse',async()=>{const x=await scenario(),p=await read(x);await run(x);eq(await read(x),p)});
 }catch(e){checks.push({name:'Exécution globale',ok:false,error:String(e)})}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length,expected:10,fixtureGroups,cleanup:'Bases fictives conservées ; aucune suppression automatique.'};
}
