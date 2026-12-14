import {captureArchive,inspectArchive} from './portable.mjs';
import {prepareRestart} from '../banc-r4p23/restart-test.mjs';
import {fingerprint} from '../banc-r4p18/association.mjs';
import {stagingPorts} from '../banc-r4p18/idb-staging.mjs';
const ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)},eq=(a,b)=>ok(JSON.stringify(a)===JSON.stringify(b));
async function rejects(f){let no=false;try{await f()}catch{no=true}ok(no,'Refus attendu')}
export async function runTests({factory=globalThis.indexedDB,locks=globalThis.navigator?.locks,active=()=>true,progress=()=>{}}={}){
 const checks=[];let fixtureGroups=0;
 const test=async(name,f)=>{ok(active());progress(name);try{await f();ok(active());checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 async function scenario(){fixtureGroups++;const ticket=await prepareRestart({factory,locks,boot:{id:crypto.randomUUID(),origin:Date.now()},active}),expectedTicketHash=ticket.ticketHash,opts={factory,locks,ticket,expectedTicketHash,active},archive=await captureArchive(opts);return {archive,opts,expectedTicketHash}}
 const verify=(x,a=x.archive,extra={})=>inspectArchive({archive:a,expectedTicketHash:x.expectedTicketHash,active,...extra});
 async function reseal(a){const {seal,...body}=a;return {...body,seal:await fingerprint(body)}}
 try{
 await test('Export JSON et reconstruction indépendante sans IndexedDB',async()=>{const x=await scenario(),a=JSON.parse(JSON.stringify(x.archive)),v=await verify(x,a);eq(v.analysisHash,x.opts.ticket.analysisHash);eq(v.records,7);eq(v.restored,false);eq(v.activated,false);eq(v.learningEligible,false);eq(await verify(x,a),v)});
 await test('Deux captures concordantes, sans écriture',async()=>{const x=await scenario();eq(await captureArchive(x.opts),x.archive);await verify(x)});
 await test('Témoin indépendant absent ou étranger refusé',async()=>{const x=await scenario();await rejects(()=>verify(x,x.archive,{expectedTicketHash:null}));await rejects(()=>verify(x,x.archive,{expectedTicketHash:'f'.repeat(64)}))});
 await test('Octets FIT altérés, même empreinte archive recalculée',async()=>{const x=await scenario(),a=structuredClone(x.archive);a.packet.next.files[0].bytes[0]^=1;await rejects(async()=>verify(x,await reseal(a)))});
 await test('Registre source altéré, même empreinte recalculée',async()=>{const x=await scenario(),a=structuredClone(x.archive);a.states.sourceRegistry.seal='e'.repeat(64);await rejects(async()=>verify(x,await reseal(a)))});
 await test('Ancre cible altérée, même empreinte recalculée',async()=>{const x=await scenario(),a=structuredClone(x.archive);a.states.targetAnchor.status='pending';await rejects(async()=>verify(x,await reseal(a)))});
 await test('Journal ou sélection altéré : refus',async()=>{const x=await scenario(),a=structuredClone(x.archive),b=structuredClone(x.archive);a.states.targetJournal.status='quarantined';b.states.selection.seal='f'.repeat(64);await rejects(async()=>verify(x,await reseal(a)));await rejects(async()=>verify(x,await reseal(b)))});
 await test('Enregistrement manquant et mode réel refusés',async()=>{const x=await scenario(),a=structuredClone(x.archive),b=structuredClone(x.archive);delete a.states.sourceAnchor;b.mode='real';await rejects(async()=>verify(x,await reseal(a)));await rejects(async()=>verify(x,await reseal(b)))});
 await test('Archive intacte exploitable malgré modification de la base originale',async()=>{const x=await scenario(),p=await stagingPorts({factory,locks,id:x.archive.packet.targetId}).openAnchor('existing');try{const a=await p.read();ok(await p.cas(a,{...a,status:'pending'}));await rejects(()=>captureArchive(x.opts));await verify(x);eq((await p.read()).status,'pending')}finally{p.close()}});
 await test('Interruption : aucune capture ni preuve',async()=>{const x=await scenario();await rejects(()=>captureArchive({...x.opts,active:()=>false}));await rejects(()=>verify(x,x.archive,{active:()=>false}));await verify(x)});
 }catch(e){checks.push({name:'Exécution globale',ok:false,error:String(e)})}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length,expected:10,fixtureGroups,cleanup:'Bases fictives conservées ; aucune suppression automatique.'};
}
