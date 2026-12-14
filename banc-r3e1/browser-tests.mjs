import {createStrictPersistent} from './persistent-strict-candidate.mjs';
import {openStrictBlocks} from './blocks-strict-candidate.mjs';
import {openStrictJournal} from './journal-strict-candidate.mjs';
import {restoreTrackedSafe,recoverTrackedSafe} from './tracked-restore-candidate.mjs';
import {makePlan,pending} from '../banc-r3c6/recovery.mjs';
import {createBlockStore,sha256} from '../banc-r3c6/blocks.mjs';
import {capturePair} from '../banc-r3c6/bridge.mjs';
import {sealCombined} from '../banc-r3c6/combined.mjs';
import {B,f} from '../a22-stockage-v3/a22v3--a21--fixtures.mjs';
const pass='phrase-fictive-R3E1-2026',same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),ok=x=>{if(!x)throw Error('Assertion non satisfaite')},eq=(a,b)=>ok(same(a,b));
const rejects=async fn=>{let bad=false;try{await fn()}catch{bad=true}ok(bad)};
export async function runTests({active=()=>true,progress=()=>{},factory=globalThis.indexedDB,locks=globalThis.navigator?.locks}={}){
 const p=createStrictPersistent({mode:'simulation',backup:B,factory}),checks=[],openHandles=new Set(),created=new Set();let source,archive,sourceDoc,sourceBlocks,sourceSnapshot,sourceState;
 const guard=()=>{if(!active())throw Error('Interruption')};
 const hold=(h,close)=>{const entry={h,close};openHandles.add(entry);return h};
 // The bank never calls deleteDatabase. Close handles, including after failure; retain only small fictitious fixtures.
 const createDoc=async n=>{const h=await p.createExclusive(n);created.add(n);return hold(h,()=>p.close(h))};
 const createBlocks=async n=>{const h=await openStrictBlocks(factory,n,'create');created.add(n);return hold(h,()=>h.close())};
 const existingDoc=n=>p.openExisting(n); // recovery closes handles itself
 const existingBlocks=n=>openStrictBlocks(factory,n,'existing');
 const fixture=async()=>{guard();const plan=makePlan(),name='cyclocoach.r3c6.journal.'+crypto.randomUUID(),journal=await openStrictJournal(factory,name,'create');created.add(name);hold(journal,()=>journal.close());return {plan,name,journal}};
 const restore=(x,extra={})=>restoreTrackedSafe({mode:'simulation',journal:x.journal,locks,blob:archive,pass,confirmed:true,backup:B,persistent:p,createDocumentExclusive:async n=>{const h=await p.createExclusive(n);created.add(n);return h},createBlocksExclusive:async n=>{const h=await openStrictBlocks(factory,n,'create');created.add(n);return h},active,planFactory:()=>x.plan,...extra});
 const recover=(x,extra={})=>recoverTrackedSafe({mode:'simulation',journal:x.journal,locks,persistent:p,openDocumentExisting:existingDoc,openBlocksExisting:existingBlocks,active,...extra});
 const closeDoc=h=>{for(const entry of openHandles)if(entry.h===h)openHandles.delete(entry);p.close(h)};
 const closeBlocks=h=>{for(const entry of openHandles)if(entry.h===h)openHandles.delete(entry);h.close()};
 const reopenJournal=async x=>{x.journal.close();for(const e of openHandles)if(e.h===x.journal)openHandles.delete(e);x.journal=await openStrictJournal(factory,x.name,'existing');hold(x.journal,()=>x.journal.close())};
 const check=async(name,fn)=>{guard();progress(name);try{await fn();guard();checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 const rawFit=new Uint8Array(f({elapsed:200})),rawGpx=new TextEncoder().encode('<gpx>fictif</gpx>');
 const fill=async(h,id,kind,raw)=>{const s=createBlockStore({mode:'simulation',port:h});await s.append(id,kind,await s.head(id,kind),raw);await s.sealOriginal(id,kind,await sha256(raw))};
 try{
 await check('Source isolée : création et archive authentifiée FIT et GPX',async()=>{source=makePlan();sourceDoc=await createDoc(source.docName);sourceBlocks=await createBlocks(source.blockName);await p.commit(sourceDoc,0,'advance',[{kind:'fit',mode:'simulation',buffer:f({elapsed:200})}]);await fill(sourceBlocks,'fit1','fit',rawFit);await fill(sourceBlocks,'gpx1','gpx',rawGpx);const pair=await capturePair({readDocument:()=>p.read(sourceDoc),validateDocument:B.validate,port:sourceBlocks,active});sourceState=pair.document();sourceSnapshot=await sourceBlocks.snapshot();archive=await sealCombined(pair,pass,pass,B,active);ok(archive.size>0)});
 await check('Création simultanée : une seule ouverture exclusive autorisée',async()=>{const plan=makePlan(),r=await Promise.allSettled([createDoc(plan.docName),createDoc(plan.docName)]);eq(r.filter(v=>v.status==='fulfilled').length,1);closeDoc(r.find(v=>v.status==='fulfilled').value);await rejects(()=>createDoc(plan.docName))});
 await check('Ouverture existante d’une destination absente : création refusée',async()=>{const plan=makePlan();await rejects(()=>p.openExisting(plan.docName));await rejects(()=>openStrictBlocks(factory,plan.blockName,'existing'));const d=await createDoc(plan.docName),b=await createBlocks(plan.blockName);eq((await p.read(d)).generation,0);eq(await b.snapshot(),{heads:[],blocks:[]});closeDoc(d);closeBlocks(b)});
 await check('Journal : transaction annulée, relecture sans intention fantôme',async()=>{const x=await fixture();await rejects(()=>x.journal.cas(null,pending(x.plan),true));await reopenJournal(x);eq(await x.journal.read(),null)});
 await check('Destination documentaire occupée : refus et contenu intact',async()=>{const x=await fixture(),d=await createDoc(x.plan.docName);await p.commit(d,0,'advance',[{kind:'fit',mode:'simulation',buffer:f({elapsed:500})}]);const before=await p.read(d);closeDoc(d);await rejects(()=>restore(x));await reopenJournal(x);eq((await x.journal.read()).status,'quarantined');const h=await p.openExisting(x.plan.docName);try{eq(await p.read(h),before)}finally{p.close(h)}});
 await check('Destination blocs occupée : refus, contenu exact et quarantaine',async()=>{const x=await fixture(),b=await createBlocks(x.plan.blockName);await fill(b,'fit1','fit',rawFit);const before=await b.snapshot();closeBlocks(b);await rejects(()=>restore(x));await reopenJournal(x);eq((await x.journal.read()).status,'quarantined');const h=await openStrictBlocks(factory,x.plan.blockName,'existing');try{eq(await h.snapshot(),before)}finally{h.close()}});
 await check('Interruption après écriture du document : quarantaine persistante',async()=>{const x=await fixture();let stop=false;await rejects(()=>restore(x,{createBlocksExclusive:async()=>{stop=true;throw Error('Interruption injectée avant création blocs')},active:()=>active()&&!stop}));await reopenJournal(x);eq((await x.journal.read()).status,'quarantined');const h=await p.openExisting(x.plan.docName);try{eq((await p.read(h)).generation,1)}finally{p.close(h)}await rejects(()=>openStrictBlocks(factory,x.plan.blockName,'existing'))});
 await check('Intention seule, nouvelle ouverture du journal : quarantaine sans création',async()=>{const x=await fixture();await x.journal.cas(null,pending(x.plan));await reopenJournal(x);eq((await recover(x)).status,'quarantined');await rejects(()=>p.openExisting(x.plan.docName));await rejects(()=>openStrictBlocks(factory,x.plan.blockName,'existing'))});
 await check('Restauration complète : preuve persistante et originaux exacts',async()=>{const x=await fixture();const r=await restore(x);eq(r.status,'ready');await reopenJournal(x);eq(await recover(x),r);const d=await p.openExisting(x.plan.docName),b=await openStrictBlocks(factory,x.plan.blockName,'existing');try{eq((await p.read(d)).state,sourceState.state);const s=createBlockStore({mode:'simulation',port:b});for(const [id,k,raw] of [['fit1','fit',rawFit],['gpx1','gpx',rawGpx]])eq([...new Uint8Array(await(await s.original(id,k)).arrayBuffer())],[...raw])}finally{p.close(d);b.close()}});
 await check('Destination vérifiée puis modifiée : quarantaine sans écrasement',async()=>{const x=await fixture();await restore(x);const d=await p.openExisting(x.plan.docName);await p.commit(d,1,'advance',[{kind:'fit',mode:'simulation',buffer:f({elapsed:600})}]);const before=await p.read(d);p.close(d);await reopenJournal(x);eq((await recover(x)).status,'quarantined');const h=await p.openExisting(x.plan.docName);try{eq(await p.read(h),before)}finally{p.close(h)}});
 await check('Journal final annulé : pas de faux succès, quarantaine',async()=>{const x=await fixture(),j=x.journal;await rejects(()=>restore(x,{journal:{name:j.name,read:()=>j.read(),cas:(before,next)=>j.cas(before,next,next.status==='ready')}}));await reopenJournal(x);eq((await x.journal.read()).status,'quarantined');const d=await p.openExisting(x.plan.docName);try{eq((await p.read(d)).state,sourceState.state)}finally{p.close(d)}});
 await check('Sources inchangées après tous les essais',async()=>{eq(await p.read(sourceDoc),sourceState);eq(await sourceBlocks.snapshot(),sourceSnapshot)});
 }catch(e){checks.push({name:'Exécution globale',ok:false,error:String(e)})}finally{for(const e of openHandles)try{e.close()}catch{}openHandles.clear()}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length,expected:12,fixtureCount:created.size,cleanup:'Aucune suppression automatique ; bases fictives isolées conservées.'};
}
