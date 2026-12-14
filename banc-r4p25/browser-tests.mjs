import {restoreSnapshot,verifySnapshot} from './restore.mjs';
import {openRestorePort} from './idb-restore.mjs';
import {captureArchive} from '../banc-r4p24/portable.mjs';
import {prepareRestart} from '../banc-r4p23/restart-test.mjs';
import {fingerprint} from '../banc-r4p18/association.mjs';
import {stagingPorts} from '../banc-r4p18/idb-staging.mjs';
const ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)},eq=(a,b)=>ok(JSON.stringify(a)===JSON.stringify(b));
async function rejects(f){let no=false;try{await f()}catch{no=true}ok(no,'Refus attendu')}
export async function runTests({factory=globalThis.indexedDB,locks=globalThis.navigator?.locks,active=()=>true,progress=()=>{}}={}){
 const checks=[];let fixtureGroups=0;
 const test=async(name,f)=>{ok(active());progress(name);try{await f();ok(active());checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 const name=id=>'cyclocoach.r4.p25.fixture.restore.'+id;
 async function scenario(){fixtureGroups++;const ticket=await prepareRestart({factory,locks,boot:{id:crypto.randomUUID(),origin:Date.now()},active}),expectedTicketHash=ticket.ticketHash,capture={factory,locks,ticket,expectedTicketHash,active},archive=await captureArchive(capture);return {factory,locks,id:crypto.randomUUID(),archive,expectedArchiveSeal:archive.seal,expectedTicketHash,confirmed:true,active,capture}}
 const restore=(x,extra={})=>restoreSnapshot({...x,...extra}),verify=(x,extra={})=>verifySnapshot({...x,...extra});
 async function read(x){const p=await openRestorePort(factory,name(x.id),'existing');try{return await p.read()}finally{p.close()}}
 async function absent(x){const p=await openRestorePort(factory,name(x.id),'create');try{eq(await p.read(),null)}finally{p.close()}}
 async function reseal(a){const {seal,...body}=a;return {...body,seal:await fingerprint(body)}}
 try{
 await test('Restauration atomique et réouverture indépendante',async()=>{const x=await scenario(),v=await restore(x);eq(v.records,7);eq(v.restored,true);eq(v.activated,false);eq(v.learningEligible,false);eq(v.phaseAttributionAuthorized,false);eq(v.analysisHash,x.capture.ticket.analysisHash);eq(await verify(x),v);eq((await read(x)).archive,x.archive)});
 await test('Sources originales inchangées après restauration',async()=>{const x=await scenario();await restore(x);eq(await captureArchive(x.capture),x.archive)});
 await test('Destination existante même vide : refus sans écrasement',async()=>{const x=await scenario();await absent(x);await rejects(()=>restore(x));eq(await read(x),null)});
 await test('Deux restaurations concurrentes : un seul succès',async()=>{const x=await scenario(),r=await Promise.allSettled([restore(x),restore(x)]);eq(r.filter(v=>v.status==='fulfilled').length,1);eq(await verify(x),r.find(v=>v.status==='fulfilled').value)});
 await test('Annulation transactionnelle : aucun état restauré',async()=>{const x=await scenario();await rejects(()=>restore(x,{abort:true}));eq(await read(x),null);await rejects(()=>verify(x));await rejects(()=>restore(x))});
 await test('Archive altérée même rescellée : aucune destination',async()=>{const x=await scenario(),a=structuredClone(x.archive);a.packet.next.files[0].bytes[0]^=1;const archive=await reseal(a);await rejects(()=>restore(x,{archive,expectedArchiveSeal:archive.seal}));await absent(x)});
 await test('Confirmation absente et témoin étranger : aucune création',async()=>{const x=await scenario();await rejects(()=>restore(x,{confirmed:false}));await rejects(()=>restore(x,{expectedTicketHash:'f'.repeat(64)}));await absent(x)});
 await test('Original détérioré : restauration depuis archive intacte',async()=>{const x=await scenario(),p=await stagingPorts({factory,locks,id:x.archive.packet.targetId}).openAnchor('existing');try{const a=await p.read();ok(await p.cas(a,{...a,status:'pending'}));await restore(x);await verify(x);eq((await p.read()).status,'pending')}finally{p.close()}});
 await test('Destination restaurée altérée : refus sans réparation',async()=>{const x=await scenario();await restore(x);const p=await openRestorePort(factory,name(x.id),'existing');try{const a=await p.read(),b={...a,seal:'e'.repeat(64)};ok(await p.cas(a,b));await rejects(()=>verify(x));eq(await p.read(),b)}finally{p.close()}});
 await test('Interruption, nom réel et ouverture absente : refus',async()=>{const x=await scenario();await rejects(()=>restore(x,{active:()=>false}));await rejects(()=>verify(x));await rejects(()=>openRestorePort(factory,'cyclocoach.real','create'));await absent(x)});
 }catch(e){checks.push({name:'Exécution globale',ok:false,error:String(e)})}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length,expected:10,fixtureGroups,cleanup:'Bases fictives conservées ; aucune suppression automatique.'};
}
