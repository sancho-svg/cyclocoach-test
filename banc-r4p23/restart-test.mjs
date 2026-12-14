import {makePacket,encodeSources,reopenAnalysis} from '../banc-r4p22/restart.mjs';
import {openPacketPort} from '../banc-r4p22/idb-packet.mjs';
import {createSelection} from '../banc-r4p20/selection.mjs';
import {openSelectionPort} from '../banc-r4p20/idb-selection.mjs';
import {verifyStaged} from '../banc-r4p19/verify-stage.mjs';
import {stagingPorts} from '../banc-r4p18/idb-staging.mjs';
import {connectCatalogue} from '../banc-r4p18/integrated-catalog.mjs';
import {setup,extension} from '../banc-r4p18/transition-fixtures.mjs';
import {planCatalogueTransition} from '../banc-r4p18/transition-plan.mjs';
import {stageCatalogueTransition} from '../banc-r4p18/stage-transition.mjs';
import {base,duration} from '../banc-r4p18/fixture-links.mjs';
import {fingerprint} from '../banc-r4p18/association.mjs';
const ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const uuid=()=>crypto.randomUUID();
const validId=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const validBoot=b=>b&&validId(b.id)&&Number.isFinite(b.origin)&&b.origin>0;
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===k.slice().sort().join(',');
async function readPacket(factory,pname){const p=await openPacketPort(factory,pname,'existing');try{return await p.read()}finally{p.close()}}
export async function prepareRestart({factory,locks,boot,active=()=>true}){
 ok(validBoot(boot)&&active(),'Contexte interrompu');const mode='simulation',ports=id=>stagingPorts({factory,locks,id});
 async function scenario(){const f=await setup(),sourceId=uuid(),targetId=uuid(),selectionId=uuid(),packetId=uuid(),name='cyclocoach.r4.p20.fixture.selection.'+selectionId,pname='cyclocoach.r4.p22.fixture.packet.'+packetId,sp=ports(sourceId),tp=ports(targetId),inputs=f.get();let r,a,j,s,p;
 try{const pair=await sp.createPairExclusive(sp.names);r=pair.registryPort;a=pair.anchorPort;const source=await connectCatalogue({mode,readSources:async()=>structuredClone(inputs),registryPort:r,anchorPort:a,exclusive:sp.pairExclusive});const zero=await source.initialize();await source.append(f.action(),zero);
 const nextSources=await extension(f),review=await source.reviewTransition(nextSources),decisions=[{key:f.key,choice:'reconfirm',reason:'Essai fictif'}],at=base+duration+3000,options={mode,source,review,nextSources,decisions,at,confirmed:true};const plan=await planCatalogueTransition(options);j=await tp.openJournal('create');const receipt=await stageCatalogueTransition({mode,id:targetId,plan,options,journal:j,exclusive:tp.exclusive,createPairExclusive:tp.createPairExclusive,active});const args={mode,id:targetId,receipt,plan,options,ports:tp,active};const reviewed=await verifyStaged(args);s=await openSelectionPort(factory,name,'create');const e=createSelection({mode,port:s,exclusive:fn=>locks.request(name,{mode:'exclusive'},fn)}),z=await e.initialize(),selectionToken=await e.select({expected:z,reviewed,args,confirmed:true,reason:'Essai fictif'});const packet=await makePacket({sourceId,targetId,selectionId,source:encodeSources(inputs),next:encodeSources(nextSources),review,decisions,at,plan,receipt,selectionToken,key:f.key});p=await openPacketPort(factory,pname,'create');ok(await p.cas(null,packet));return {pname,seal:packet.seal,sourceId,targetId,name};
 }finally{for(const x of [r,a,j,s,p])try{x?.close()}catch{}}}
 const x=await scenario();const v=await reopenAnalysis({factory,locks,packet:await readPacket(factory,x.pname),expectedSeal:x.seal,active});
 ok(active()&&hex(v.proofHash)&&v.analysis.description.fitTimerSeconds===1200&&v.activated===false&&v.phaseAttributionAuthorized===false&&v.learningEligible===false&&v.officialScore===null,'Résultat initial incompatible');
 const body={schema:'R4-P23-ticket-v1',mode,boot:structuredClone(boot),packetName:x.pname,packetSeal:x.seal,analysisHash:v.proofHash};return {...body,ticketHash:await fingerprint(body)};
}
export async function resumeRestart({factory,locks,boot,ticket,active=()=>true}){
 const t=structuredClone(ticket);ok(active()&&validBoot(boot),'Contexte interrompu');
 ok(exact(t,['schema','mode','boot','packetName','packetSeal','analysisHash','ticketHash'])&&t.schema==='R4-P23-ticket-v1'&&t.mode==='simulation'&&validBoot(t.boot)&&hex(t.packetSeal)&&hex(t.analysisHash)&&hex(t.ticketHash),'Témoin incompatible');
 const {ticketHash,...body}=t;ok(await fingerprint(body)===ticketHash,'Témoin altéré');
 ok(boot.id!==t.boot.id&&boot.origin>t.boot.origin,'Nouvelle ouverture de page requise');
 ok(typeof t.packetName==='string'&&t.packetName.startsWith('cyclocoach.r4.p22.fixture.packet.')&&validId(t.packetName.slice('cyclocoach.r4.p22.fixture.packet.'.length)),'Nom fictif requis');
 const packet=await readPacket(factory,t.packetName);const run=()=>reopenAnalysis({factory,locks,packet,expectedSeal:t.packetSeal,active});const a=await run(),b=await run();
 ok(active()&&a.proofHash===t.analysisHash&&b.proofHash===a.proofHash,'Résultat divergent');
 ok(await fingerprint(await readPacket(factory,t.packetName))===await fingerprint(packet),'Paquet modifié');
 ok(a.activated===false&&a.phaseAttributionAuthorized===false&&a.learningEligible===false&&a.officialScore===null&&a.analysis.description.fitTimerSeconds===1200&&active(),'Résultat hors périmètre');
 return {version:'R4-P23-browser',mode:'simulation',hardware:false,bootBefore:t.boot,bootAfter:structuredClone(boot),ticketHash,packetSeal:t.packetSeal,analysisHashBefore:t.analysisHash,analysisHashAfter:a.proofHash,checks:[{name:'Témoin indépendant intact',ok:true},{name:'Nouveau contexte de page',ok:true},{name:'Reconstruction des bases existantes',ok:true},{name:'Analyse identique au témoin',ok:true},{name:'Deux relectures concordantes',ok:true},{name:'Paquet sauvegardé intact',ok:true},{name:'Aucune activation, phase ou apprentissage',ok:true}],passed:7,total:7,processRestartProven:false};
}
