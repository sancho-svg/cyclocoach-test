// R4-P25: isolated immutable archive snapshot, no live database activation.
import {fingerprint} from '../banc-r4p18/association.mjs';
import {inspectArchive} from '../banc-r4p24/portable.mjs';
import {openRestorePort} from './idb-restore.mjs';
const check=(x,m)=>{if(!x)throw Error(m)},copy=structuredClone;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===k.slice().sort().join(',');
const nameOf=id=>{check(uuid(id),'Identifiant fictif requis');return 'cyclocoach.r4.p25.fixture.restore.'+id};
async function verifyRecord({record,id,expectedArchiveSeal,expectedTicketHash,active}){
 check(active()&&hex(expectedArchiveSeal)&&hex(expectedTicketHash),'Témoins indépendants requis');
 check(exact(record,['schema','mode','id','archive','seal'])&&record.schema==='R4-P25-v1'&&record.mode==='simulation'&&record.id===id&&record.archive?.seal===expectedArchiveSeal,'Destination incompatible');
 const {seal,...body}=record;check(hex(seal)&&await fingerprint(body)===seal,'Destination altérée');
 const v=await inspectArchive({archive:record.archive,expectedTicketHash,active});check(active(),'Interruption');
 return {schema:'R4-P25-proof-v1',mode:'simulation',id,archiveSeal:v.archiveSeal,analysisHash:v.analysisHash,recordSeal:seal,records:v.records,restored:true,scope:'isolated-snapshot',activated:false,phaseAttributionAuthorized:false,learningEligible:false};
}
export async function restoreSnapshot({factory,locks,id,archive,expectedArchiveSeal,expectedTicketHash,confirmed,active=()=>true,abort=false}){
 const name=nameOf(id);check(confirmed===true&&active()&&hex(expectedArchiveSeal)&&archive?.seal===expectedArchiveSeal,'Restauration non confirmée');
 const body={schema:'R4-P25-v1',mode:'simulation',id,archive:copy(archive)},record={...body,seal:await fingerprint(body)};
 const opts={id,expectedArchiveSeal,expectedTicketHash,active};await verifyRecord({...opts,record});
 return locks.request(name,{mode:'exclusive'},async()=>{check(active(),'Interruption');const p=await openRestorePort(factory,name,'create');try{check(active(),'Interruption');check(await p.cas(null,record,{abort})===true,'Écriture non confirmée');const proof=await verifyRecord({...opts,record:await p.read()});check(active(),'Interruption');return proof}finally{p.close()}});
}
export async function verifySnapshot({factory,locks,id,expectedArchiveSeal,expectedTicketHash,active=()=>true}){
 const name=nameOf(id);check(active()&&hex(expectedArchiveSeal)&&hex(expectedTicketHash),'Témoins indépendants requis');
 return locks.request(name,{mode:'exclusive'},async()=>{check(active(),'Interruption');const p=await openRestorePort(factory,name,'existing');try{const record=await p.read(),proof=await verifyRecord({record,id,expectedArchiveSeal,expectedTicketHash,active});check(await fingerprint(await p.read())===await fingerprint(record)&&active(),'Modification pendant lecture');return proof}finally{p.close()}});
}
