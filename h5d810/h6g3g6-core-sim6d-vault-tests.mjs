import * as S from './h6g3g6-core-sim6d-store.mjs';
import * as C from './h6g3g6-core-sim6d-session.mjs';
import * as Old from './h6g3g6-core-sim6d-input-tests.mjs';
import {input} from './h6g3g6-core-sim6d-input.mjs';
import {plan} from './h6g3g6-core-sim6d-bridge.mjs';
import {replayDB} from './h6g3g6-core-sim6d-long.mjs';
import * as B from './h6g3g6-core-sim6d-blocks.mjs';
import * as P from './h6g3g6-core-sim6d-package.mjs';
import * as Stage from './h6g3g6-core-sim6d-staged.mjs';
import * as V from './h6g3g6-core-sim6d-vault.mjs';
const PREFIX=S.DB+'.test.stream.trace.vault.', PASS='CycloCoach-SIM6D-Simulation';
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b), packet=(at,value)=>({mode:'simulation',at,value});
const owned=n=>n?.startsWith(PREFIX)||n?.startsWith(V.PREFIX)||n?.startsWith(V.WORK)||n?.startsWith(S.DB+'.test.stage.test.')||n?.startsWith(S.DB+'.test.stream.trace.');
export const EXPECTED=Old.EXPECTED+18;
export async function cleanup(){for(const x of await indexedDB.databases())if(owned(x.name))await S.drop(x.name)}
export async function run({signal,progress=()=>{}}={}){
 const base=await Old.run();let tests=[...base.tests],report={base:base.report},error=base.error,src,vault,dst,parallel,token;
 const tag=S.uid(),sn=PREFIX+tag+'.source',dn=PREFIX+tag+'.destination',vn=V.PREFIX+tag,pn=V.PREFIX+tag+'.parallel';
 const check=(name,ok)=>{tests.push({name:'Coffre tracé : '+name,ok:!!ok});progress(name);if(!ok)throw Error(name);if(signal?.aborted)throw Error('Annulé')}, reject=async(f,part)=>{try{await f();return false}catch(e){return !part||e.message.includes(part)}}, opts={signal,progress:p=>progress(`Blocs : ${p.blocks??''} · lignes : ${p.rows??p.done??''}`),detail:p=>progress(`${p.subphase} · ${p.done??0}/${p.total??'?'}`)};
 let wall=1000;const scans=[],packages=[],gens=[],ids=[],journals=[];
 async function append(n){let start=wall,t=0,x=await C.command(src,(await S.state(src)).revision,'start',{wall:start,planInput:plan()}),id=x.activity.id,a=input(),c,h,g,emitted=[];ids.push(id);
 const connect=()=>{a.start(t);c=a.connect('cadence',t);h=a.connect('heart',t);g=a.connect('gps',t)};connect();
 const frame=k=>{let m=k%600;if(m===30)a.disconnect(c,t);if(m===40)c=a.connect('cadence',t);if(m<30||m>=40)a.receive(c,packet(t,m<30?80:m<55?0:m<75?90:m<150?100:90),t);if(m<45||m>=60)a.receive(h,packet(t,136),t);a.receive(g,packet(t,{grade:5,speed:18,quality:m>=65&&m<70?'bad':'good'}),t);let f=a.sample(t);t+=1000;return f};
 const cmd=async(action,extras={})=>{if(signal?.aborted)throw Error('Annulé');x=await C.command(src,x.meta.revision,action,{wall,...extras});emitted.push(...x.newNotices)};
 while(x.activity.count<n){const k=x.activity.count;if(k===60){a.suspend(t);wall=start+t;await cmd('pause');t+=10000;wall=start+t;await cmd('resume');connect()}let end=k<60?Math.min(n,60):n;let count=Math.min(120,end-k),frames=Array.from({length:count},(_,i)=>frame(k+i));wall=start+t-1000;await cmd('sample',{n:count,frames});if(k%600===60)progress(`Séance ${ids.length} : ${x.activity.count}/${n}`)}
 wall=start+t;await cmd('finish');let archived=await replayDB(S,src,id,{signal});if(archived.samples!==n||archived.gaps!==1||!eq(archived.journal,emitted)||archived.phase!=='ended')throw Error('Scénario de coffre incohérent');journals.push(archived);wall+=1000;
 let scan=await B.scan(src,opts);await Stage.validate(src,scan,opts);let pkg=await P.create(src,PASS,PASS,opts);scans.push(scan);packages.push(pkg);return pkg;
 }
 const metadataMatches=(g,i)=>g.manifestSha256===scans[i].manifestSha256&&g.chainEnd===scans[i].chainEnd&&eq(g.counts,scans[i].counts)&&g.size===packages[i].blob.size;
 const put=async row=>new Promise((ok,no)=>{const tx=src.transaction(['samples'],'readwrite');tx.oncomplete=ok;tx.onabort=()=>no(tx.error??Error('Écriture annulée'));tx.objectStore('samples').put(row)});
 try{
 if(!base.ok)throw Error('Régression SIM6B');src=await S.open(sn);vault=await V.open(vn);dst=await S.open(dn);check('coffre neuf vide et indépendant',(await V.list(vault)).length===0);
 let p=await append(120);let g=await V.keep(vault,p.blob,PASS,opts);gens.push(g);check('première génération authentifiée et relue',g.generation===1&&metadataMatches(g,0)&&eq(await V.list(vault),[g]));
 let duplicate=await P.create(src,PASS,PASS,opts);check('doublon rechiffré refusé sans rotation',await V.fingerprint(duplicate.blob)!==g.cipherFingerprint&&await reject(()=>V.keep(vault,duplicate.blob,PASS,opts),'Doublon')&&eq(await V.list(vault),[g]));
 p=await append(600);g=await V.keep(vault,p.blob,PASS,opts);gens.push(g);check('seconde génération, ancienne intacte',g.generation===2&&metadataMatches(g,1)&&eq(await V.list(vault),[...gens].reverse()));
 p=await append(3600);g=await V.keep(vault,p.blob,PASS,opts);gens.push(g);let before=await V.list(vault);check('trois générations de tailles croissantes',g.generation===3&&metadataMatches(g,2)&&g.counts.samples===4320&&eq(before,[...gens].reverse()));
 p=await append(1200);check('mauvaise phrase secrète, trois générations intactes',await reject(()=>V.keep(vault,p.blob,'Phrase-fictive-incorrecte',opts),'Authentification')&&eq(await V.list(vault),before));
 check('fichier tronqué refusé, trois générations intactes',await reject(()=>V.keep(vault,p.blob.slice(0,-1),PASS,opts))&&eq(await V.list(vault),before));
 const row=(await S.rows(src,'samples',ids[0],0,1))[0],bad=structuredClone(row);bad.trace.sources.cadence.receivedAt=1;await put(bad);let forged;try{forged=await P.create(src,PASS,PASS,opts)}finally{await put(row)}
 check('archive authentique mais trace incohérente refusée',await reject(()=>V.keep(vault,forged.blob,PASS,opts))&&eq(await V.list(vault),before)&&eq(await B.scan(src,opts),scans[3]));
 const cancel=new AbortController();cancel.abort();check('annulation avant préparation, coffre intact',await reject(()=>V.keep(vault,p.blob,PASS,{signal:cancel.signal}),'annulée')&&eq(await V.list(vault),before));
 check('annulation pendant validation, coffre intact',await (async()=>{const a=new AbortController();return reject(()=>V.keep(vault,p.blob,PASS,{signal:a.signal,progress:()=>a.abort()}),'annulée')})()&&eq(await V.list(vault),before));
 check('échec après écriture avant commit, trois générations intactes',await reject(()=>V.keep(vault,p.blob,PASS,{...opts,abort:true}),'Rotation interrompue')&&eq(await V.list(vault),before));
 vault.close();vault=await V.open(vn);check('réouverture après échec : trois générations identiques',eq(await V.list(vault),before));
 g=await V.keep(vault,p.blob,PASS,opts);gens.push(g);let final=await V.list(vault);check('quatrième génération : seule la plus ancienne remplacée',g.generation===4&&metadataMatches(g,3)&&eq(final,gens.slice(1).reverse())&&await reject(()=>V.retrieve(vault,1,PASS,opts),'Génération absente'));
 vault.close();vault=await V.open(vn);let old=await V.retrieve(vault,2,PASS,opts);check('ancienne génération authentifiée après réouverture',eq(await V.list(vault),final)&&eq(old.metadata,gens[1])&&await V.fingerprint(old.blob)===gens[1].cipherFingerprint);
 token=await Stage.preview(dst,old.blob,PASS,opts);let restored=await Stage.restore(dst,token,true,opts);token=null;dst.close();dst=await S.open(dn);let scan=await B.scan(dst,opts),replayed=[];for(const id of ids.slice(0,2))replayed.push(await replayDB(S,dst,id,{signal}));report.restored={generation:2,scan,journals:replayed.map(x=>({samples:x.samples,gaps:x.gaps,journal:x.journal})),matches:eq(scan,scans[1])&&eq(replayed,journals.slice(0,2))};
 check('restauration ancienne intégrale, traces et journaux identiques',restored.restored&&restored.temporaryRemoved&&report.restored.matches&&await reject(()=>Stage.preview(dst,old.blob,PASS,opts),'Base occupée')&&eq(await B.scan(dst,opts),scan));
 // Concurrence : deux vérifications indépendantes puis transactions IDB sérialisées, seul un doublon est accepté.
 parallel=await V.open(pn);let results=await Promise.allSettled([V.keep(parallel,packages[0].blob,PASS,opts),V.keep(parallel,duplicate.blob,PASS,opts)]);report.concurrent={accepted:results.filter(x=>x.status==='fulfilled').length,rejected:results.filter(x=>x.status==='rejected').length};check('deux ajouts simultanés du même contenu : un seul accepté',report.concurrent.accepted===1&&report.concurrent.rejected===1&&results.find(x=>x.status==='rejected').reason.message.includes('Doublon')&&(await V.list(parallel)).length===1);
 await V.damageTest(vault,3);let unaffected=await V.retrieve(vault,4,PASS,opts);check('corruption isolée détectée, générations 2 et 4 accessibles',await reject(()=>V.retrieve(vault,3,PASS,opts),'Intégrité')&&eq(unaffected.metadata,gens[3])&&eq((await V.retrieve(vault,2,PASS,opts)).metadata,gens[1])&&eq(await B.scan(src,opts),scans[3]));
 report.generations=gens;report.afterRotation=final;report.source=scans[3];report.scenario={activities:4,samples:5520,sizes:[120,600,3600,1200],journalCounts:journals.map(x=>x.journal.length),gaps:journals.map(x=>x.gaps),memoryMeasured:false};
 }catch(e){error=e.message}finally{if(token)try{await Stage.cancel(token)}catch(e){error??=e.message}for(const d of [src,dst,vault,parallel])d?.close();let failures=[];for(const name of [sn,dn,vn,pn])try{await S.drop(name)}catch(e){failures.push(e.message)}let remaining=null;try{remaining=(await indexedDB.databases()).filter(x=>owned(x.name)).length}catch(e){failures.push(e.message)}report.cleanup={remaining,failures};tests.push({name:'Coffre tracé : nettoyage des seules bases de test',ok:remaining===0&&!failures.length});}
 return {bank:'CORE-SIM6D',mode:'simulation',tests,passed:tests.filter(t=>t.ok).length,total:tests.length,expected:EXPECTED,ok:!error&&!signal?.aborted&&tests.length===EXPECTED&&tests.every(t=>t.ok),error,report};
}
