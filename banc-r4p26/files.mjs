// R4-P26: explicit portable file round trip, simulation only.
import {fingerprint} from '../banc-r4p18/association.mjs';
import {prepareRestart} from '../banc-r4p23/restart-test.mjs';
import {captureArchive,inspectArchive} from '../banc-r4p24/portable.mjs';
import {restoreSnapshot,verifySnapshot} from '../banc-r4p25/restore.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const validBoot=b=>b&&uuid(b.id)&&Number.isFinite(b.origin)&&b.origin>0;
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===k.slice().sort().join(',');
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
const encode=s=>new TextEncoder().encode(s);
const parse=bytes=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
const guard=active=>check(active(),'Interruption');
export async function exportFiles({factory,locks,boot,active=()=>true}){
 check(validBoot(boot),'Contexte fictif requis');guard(active);
 const ticket=await prepareRestart({factory,locks,boot,active});
 const archive=await captureArchive({factory,locks,ticket,expectedTicketHash:ticket.ticketHash,active});
 const archiveText=JSON.stringify(archive),bytes=encode(archiveText);check(bytes.length<=8*1024*1024,'Archive trop volumineuse');
 const body={schema:'R4-P26-witness-v1',mode:'simulation',boot:structuredClone(boot),restoreId:crypto.randomUUID(),byteLength:bytes.length,fileHash:await digest(bytes),archiveSeal:archive.seal,ticketHash:ticket.ticketHash,analysisHash:ticket.analysisHash};
 const witness={...body,seal:await fingerprint(body)};guard(active);return {archiveText,witnessText:JSON.stringify(witness),witness};
}
export async function reviewFiles({archiveBytes,witnessBytes,boot,active=()=>true}){
 guard(active);check(validBoot(boot)&&archiveBytes instanceof Uint8Array&&archiveBytes.length>0&&archiveBytes.length<=8*1024*1024&&witnessBytes instanceof Uint8Array&&witnessBytes.length>0&&witnessBytes.length<=16384,'Fichiers incompatibles');
 const bytes=archiveBytes.slice(),w=parse(witnessBytes.slice());
 check(exact(w,['schema','mode','boot','restoreId','byteLength','fileHash','archiveSeal','ticketHash','analysisHash','seal'])&&w.schema==='R4-P26-witness-v1'&&w.mode==='simulation'&&validBoot(w.boot)&&uuid(w.restoreId)&&[w.fileHash,w.archiveSeal,w.ticketHash,w.analysisHash,w.seal].every(hex),'Témoin incompatible');
 const {seal,...body}=w;check(await fingerprint(body)===seal,'Témoin altéré');check(boot.id!==w.boot.id&&boot.origin>w.boot.origin,'Recharger la page avant import');
 check(bytes.length===w.byteLength&&await digest(bytes)===w.fileHash,'Fichier différent du témoin');
 const archive=parse(bytes);check(archive?.seal===w.archiveSeal,'Archive différente');
 const v=await inspectArchive({archive,expectedTicketHash:w.ticketHash,active});check(v.analysisHash===w.analysisHash&&v.records===7,'Analyse divergente');guard(active);
 return {archive,witness:w,review:{id:w.restoreId,witnessSeal:w.seal,archiveSeal:w.archiveSeal,analysisHash:w.analysisHash,fileHash:w.fileHash,records:v.records}};
}
export async function importFiles({factory,locks,reviewed,confirmed,recheckOnly=false,active=()=>true,...inputs}){
 check(confirmed===true,'Confirmation requise');const old=structuredClone(reviewed);
 const {archive,witness:w,review}=await reviewFiles({...inputs,active});check(await fingerprint(old)===await fingerprint(review),'Revue périmée');guard(active);
 const opts={factory,locks,id:w.restoreId,expectedArchiveSeal:w.archiveSeal,expectedTicketHash:w.ticketHash,active};
 const a=recheckOnly?await verifySnapshot(opts):await restoreSnapshot({...opts,archive,confirmed:true});
 const b=await verifySnapshot(opts);check(await fingerprint(a)===await fingerprint(b)&&b.analysisHash===w.analysisHash&&b.restored===true&&b.activated===false&&b.phaseAttributionAuthorized===false&&b.learningEligible===false,'Relecture divergente');guard(active);
 return {version:'R4-P26-browser',mode:'simulation',hardware:false,bootBefore:w.boot,bootAfter:structuredClone(inputs.boot),witnessSeal:w.seal,fileHash:w.fileHash,archiveSeal:w.archiveSeal,analysisHashBefore:w.analysisHash,analysisHashAfter:b.analysisHash,recordSeal:b.recordSeal,recheckOnly,checks:['Témoin séparé intact','Nouveau contexte de page','Fichier exact vérifié','Analyse reconstruite avant écriture','Destination isolée restaurée','Relecture identique après réouverture','Aucune activation, phase ou apprentissage'].map(name=>({name,ok:true})),passed:7,total:7};
}
