// R4-P24: read-only portable fixture archive, independently checked in memory.
import {fingerprint} from '../banc-r4p18/association.mjs';
import {stagingPorts} from '../banc-r4p18/idb-staging.mjs';
import {connectCatalogue} from '../banc-r4p18/integrated-catalog.mjs';
import {openSelectionPort} from '../banc-r4p20/idb-selection.mjs';
import {openPacketPort} from '../banc-r4p22/idb-packet.mjs';
import {makePacket} from '../banc-r4p22/restart.mjs';
import {inspectSelected} from '../banc-r4p21/selected-analysis.mjs';
const check=(x,m)=>{if(!x)throw Error(m)},copy=structuredClone;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===k.slice().sort().join(',');
const prefix='cyclocoach.r4.p22.fixture.packet.',stage='cyclocoach.r4.p17.fixture.';
const keys=['sourceRegistry','sourceAnchor','targetRegistry','targetAnchor','targetJournal','selection'];
const guard=active=>check(active(),'Interruption');
const same=async(a,b)=>await fingerprint(a)===await fingerprint(b);
async function ticketCheck(t,expected){check(exact(t,['schema','mode','boot','packetName','packetSeal','analysisHash','ticketHash'])&&t.schema==='R4-P23-ticket-v1'&&t.mode==='simulation'&&typeof t.packetName==='string'&&t.packetName.startsWith(prefix)&&uuid(t.packetName.slice(prefix.length))&&hex(expected)&&t.ticketHash===expected&&hex(t.packetSeal)&&hex(t.analysisHash),'Témoin indépendant incompatible');const {ticketHash,...b}=t;check(await fingerprint(b)===ticketHash,'Témoin altéré')}
async function packetCheck(p,t){check(p?.schema==='R4-P22-v1'&&p.mode==='simulation'&&p.seal===t.packetSeal,'Paquet incompatible');const {schema,mode,seal,...body}=p;check((await makePacket(body)).seal===seal,'Paquet altéré')}
const decode=s=>({sessions:copy(s.sessions),files:s.files.map(f=>({...copy(f),bytes:Uint8Array.from(f.bytes)}))});
async function read(open){const p=await open('existing');try{return await p.read()}finally{p.close()}}
export async function inspectArchive({archive,expectedTicketHash,active=()=>true}){
 guard(active);check(exact(archive,['schema','mode','ticket','packet','states','seal'])&&archive.schema==='R4-P24-v1'&&archive.mode==='simulation'&&exact(archive.states,keys)&&hex(archive.seal),'Archive incompatible');
 const size=JSON.stringify(archive).length;check(size<=8*1024*1024,'Archive trop volumineuse');const a=copy(archive),{seal,...body}=a;check(await fingerprint(body)===seal,'Archive altérée');
 const {ticket:t,packet:p,states:s}=a;await ticketCheck(t,expectedTicketHash);await packetCheck(p,t);guard(active);
 const ro=(name,value)=>Object.freeze({name,read:async()=>copy(value),cas:()=>{throw Error('Lecture seule')},close:()=>{}}),exclusive=async fn=>fn();
 const open=(name,v)=>async intent=>{check(intent==='existing','Création interdite');return ro(name,v)};
 const source=await connectCatalogue({mode:'simulation',readSources:async()=>decode(p.source),registryPort:ro(stage+'registry.'+p.sourceId,s.sourceRegistry),anchorPort:ro(stage+'anchor.'+p.sourceId,s.sourceAnchor),exclusive});
 const names={registry:stage+'registry.'+p.targetId,anchor:stage+'anchor.'+p.targetId},journalName=stage+'journal.'+p.targetId;
 const ports={names,journalName,exclusive,pairExclusive:exclusive,openRegistry:open(names.registry,s.targetRegistry),openAnchor:open(names.anchor,s.targetAnchor),openJournal:open(journalName,s.targetJournal)};
 const v=await inspectSelected({mode:'simulation',selectionPort:ro('selection',s.selection),selectionExclusive:exclusive,expected:p.selectionToken,key:p.key,active,args:{mode:'simulation',id:p.targetId,receipt:p.receipt,plan:p.plan,options:{mode:'simulation',source,review:p.review,nextSources:decode(p.next),decisions:p.decisions,at:p.at,confirmed:true},ports,active}});
 guard(active);check(v.proofHash===t.analysisHash&&v.activated===false&&v.phaseAttributionAuthorized===false&&v.learningEligible===false&&v.officialScore===null,'Analyse divergente');
 return {schema:'R4-P24-check-v1',mode:'simulation',archiveSeal:seal,analysisHash:v.proofHash,records:7,restored:false,activated:false,phaseAttributionAuthorized:false,learningEligible:false};
}
export async function captureArchive({factory,locks,ticket,expectedTicketHash,active=()=>true}){
 const t=copy(ticket);await ticketCheck(t,expectedTicketHash);guard(active);
 const packet=()=>read(i=>openPacketPort(factory,t.packetName,i));const p=await packet();await packetCheck(p,t);
 const sp=stagingPorts({factory,locks,id:p.sourceId}),tp=stagingPorts({factory,locks,id:p.targetId});
 const snapshot=async()=>{guard(active);const [sourceRegistry,sourceAnchor,targetRegistry,targetAnchor,targetJournal,selection]=await Promise.all([read(sp.openRegistry),read(sp.openAnchor),read(tp.openRegistry),read(tp.openAnchor),read(tp.openJournal),read(i=>openSelectionPort(factory,'cyclocoach.r4.p20.fixture.selection.'+p.selectionId,i))]);return {sourceRegistry,sourceAnchor,targetRegistry,targetAnchor,targetJournal,selection}};
 const states=await snapshot(),body={schema:'R4-P24-v1',mode:'simulation',ticket:t,packet:p,states},archive={...body,seal:await fingerprint(body)};
 await inspectArchive({archive,expectedTicketHash,active});check(await same(states,await snapshot())&&await same(p,await packet()),'Modification pendant capture');guard(active);return archive;
}
