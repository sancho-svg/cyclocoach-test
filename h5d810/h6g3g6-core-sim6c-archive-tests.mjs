import * as S from './h6g3g6-core-sim6c-store.mjs';
import * as C from './h6g3g6-core-sim6c-session.mjs';
import * as Old from './h6g3g6-core-sim6c-input-tests.mjs';
import {input,rowFrame} from './h6g3g6-core-sim6c-input.mjs';
import {plan} from './h6g3g6-core-sim6c-bridge.mjs';
import {replayDB,MAX_SAMPLES} from './h6g3g6-core-sim6c-long.mjs';
import * as B from './h6g3g6-core-sim6c-blocks.mjs';
import * as P from './h6g3g6-core-sim6c-package.mjs';
import * as Stage from './h6g3g6-core-sim6c-staged.mjs';
const prefix=S.DB+'.test.stream.trace.archive.',PASS='CycloCoach-SIM6C-Simulation';
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),packet=(at,value)=>({mode:'simulation',at,value});
export const EXPECTED=Old.EXPECTED+14;
export async function cleanup(){for(const x of await indexedDB.databases())if(x.name?.startsWith(S.DB+'.test.stream.trace.')||x.name?.startsWith(S.DB+'.test.stage.test.'))await S.drop(x.name);}
export async function run({signal,progress=()=>{}}={}){
 const testLimit=MAX_SAMPLES;
 const base=await Old.run();let tests=[...base.tests],report={base:base.report},error=base.error,src,dst,token;
 const sn=prefix+S.uid()+'.source',dn=prefix+S.uid()+'.destination',check=(name,ok)=>{tests.push({name:'Archive tracée : '+name,ok:!!ok});progress(name);if(!ok)throw Error(name);if(signal?.aborted)throw Error('Annulé');};
 const reject=async f=>{try{await f();return false}catch{return true}},opts={signal,progress:p=>progress(`Blocs : ${p.blocks??''} · lignes : ${p.rows??p.done??''}`),detail:p=>progress(`${p.subphase} · ${p.done??0}/${p.total??'?'}`)};
 try{
 if(!base.ok)throw Error('Régression SIM6B');
 src=await S.open(sn);dst=await S.open(dn);let wall=1000,t=0,x=await C.command(src,0,'start',{wall,planInput:plan()}),id=x.activity.id,a=input(),c,h,g,emitted=[],individual=0,batches=0,maxSingleMs=0,maxBatchMs=0,atomic=false;
 const connect=()=>{a.start(t);c=a.connect('cadence',t);h=a.connect('heart',t);g=a.connect('gps',t)};connect();
 const frame=k=>{let m=k%600;if(m===30)a.disconnect(c,t);if(m===40)c=a.connect('cadence',t);if(m<30||m>=40)a.receive(c,packet(t,m<30?80:m<55?0:m<75?90:m<150?100:90),t);if(m<45||m>=60)a.receive(h,packet(t,136),t);a.receive(g,packet(t,{grade:5,speed:18,quality:m>=65&&m<70?'bad':'good'}),t);let f=a.sample(t);t+=1000;return f;};
 const cmd=async(action,extras={})=>{if(signal?.aborted)throw Error('Annulé');x=await C.command(src,x.meta.revision,action,{wall,...extras});emitted.push(...x.newNotices)};
 const fill=async(target,single=false)=>{while(x.activity.count<target){let start=x.activity.count,n=Math.min(single?1:120,target-start);const frames=Array.from({length:n},(_,i)=>frame(start+i));wall=1000+t-1000;let prior=x;if(single&&start===16){const refused=await reject(()=>C.command(src,prior.meta.revision,'sample',{wall,n,frames,abort:true}));atomic=refused&&eq((await C.read(src)).activity,prior.activity)&&(await S.state(src)).revision===prior.meta.revision&&!(await S.rows(src,'samples',id,start,1)).length;}let before=performance.now();await cmd('sample',{n,frames});let ms=performance.now()-before;if(single){individual++;maxSingleMs=Math.max(maxSingleMs,ms)}else{batches++;maxBatchMs=Math.max(maxBatchMs,ms)}if(single&&start===16)atomic=atomic&&x.newNotices.some(n=>n.at===16000);if((individual+batches)%30===0)progress(`Mesures tracées : ${x.activity.count}/${testLimit}`);}};
 check('départ sans mesure ni journal monolithique',x.activity.count===0&&x.activity.coachJournalCount===0&&!Object.hasOwn(x.activity,'coachJournal'));
 await fill(240,true);let live=await replayDB(S,src,id,{signal});check('240 écritures individuelles, trace et journal reproductibles',individual===240&&live.samples===240&&eq(live.journal,emitted)&&emitted.length>0);
 check('annulation atomique de la mesure et de la consigne',atomic);
 a.suspend(t);src.close();src=await S.open(sn);wall=1000+t+30000;await cmd('recover');check('récupération suspendue sans nouvelle mesure ni consigne',x.activity.count===240&&x.activity.phase==='interrupted'&&x.newNotices.length===0);
 t+=35000;wall=1000+t;await cmd('resume');connect();check('reprise volontaire sans référence',x.activity.count===240&&x.activity.inputEpoch===2&&x.newNotices.length===0);
 // Interrupt only at a cycle boundary, so link state is deterministic.
 const midpoint=Math.max(600,Math.floor(testLimit/1200)*600);await fill(midpoint);a.suspend(t);wall=1000+t;await cmd('pause');t+=1200000;wall=1000+t;await cmd('resume');connect();await fill(testLimit);
 live=await replayDB(S,src,id,{signal,progress:n=>progress(`Relecture : ${n}/${testLimit}`)});report.live=live;report.metrics={individualTransactions:individual,batchTransactions:batches,maxSingleMs,maxBatchMs,checkpointBytes:new TextEncoder().encode(JSON.stringify(x.activity.coachState)).length,memoryMeasured:false,capacityTest:testLimit===MAX_SAMPLES};
 check('flux tracé complet, deux ruptures et journal réparti',live.samples===testLimit&&live.gaps===2&&eq(live.journal,emitted)&&x.activity.coachJournalCount===emitted.length&&!Object.hasOwn(x.activity,'coachJournal'));
 const extra=frame(testLimit),prev=x;wall=1000+t-1000;check('86 401e mesure refusée sans modification',await (async()=>{try{await C.command(src,prev.meta.revision,'sample',{wall,frames:[extra]});return false}catch(e){return e.message.includes('Plafond du banc long')}})()&&eq((await C.read(src)).activity,prev.activity)&&(await S.state(src)).revision===prev.meta.revision&&!(await S.rows(src,'samples',id,MAX_SAMPLES,1)).length);
 await cmd('finish');report.archived=await replayDB(S,src,id,{signal});check('clôture sans état actif ni trace de reprise',x.activity.phase==='ended'&&!Object.hasOwn(x.activity,'inputCursor')&&!Object.hasOwn(x.activity,'coachState')&&eq(live.journal,report.archived.journal));
 report.source=await B.scan(src,opts);await Stage.validate(src,report.source,opts);let pkg=await P.create(src,PASS,PASS,opts);report.package=pkg.metrics;check('sauvegarde chiffrée authentifiée avec toutes les mesures',pkg.metrics.counts.samples===testLimit&&pkg.metrics.manifestSha256===report.source.manifestSha256);
 check('phrase secrète erronée refusée, destination vide',await reject(()=>Stage.preview(dst,pkg.blob,'Phrase-fictive-incorrecte',opts))&&Object.values(await S.counts(dst)).every(n=>n===0));
 token=await Stage.preview(dst,pkg.blob,PASS,opts);const result=await Stage.restore(dst,token,true,opts);token=null;dst.close();dst=await S.open(dn);report.destination=await B.scan(dst,opts);report.restored=await replayDB(S,dst,id,{signal});check('restauration et relecture intégrales',result.restored&&result.temporaryRemoved&&eq(report.source,report.destination)&&eq(report.archived,report.restored));
 const put=async row=>new Promise((ok,no)=>{const tx=dst.transaction(['samples'],'readwrite');tx.oncomplete=ok;tx.onabort=()=>no(tx.error);tx.objectStore('samples').put(row)});
 const row=(await S.rows(dst,'samples',id,0,1))[0],bad=structuredClone(row);bad.trace.sources.cadence.receivedAt=1;await put(bad);let refused=await reject(()=>Stage.validate(dst,report.destination,opts));await put(row);const badEpoch=structuredClone(row);badEpoch.trace.epoch=2;await put(badEpoch);let refusedEpoch=await reject(()=>Stage.validate(dst,report.destination,opts));await put(row);
 check('restauration refuse trace falsifiée et génération hors séance',refused&&refusedEpoch);
 const msg=(await S.rows(dst,'samples',id,16,1))[0];await put({...msg,coachNotices:[]});const invalid=await reject(()=>Stage.validate(dst,report.destination,opts));await put(msg);check('restauration refuse consigne manquante et source inchangée',invalid&&eq(report.source,await B.scan(src,opts))&&eq(report.destination,await B.scan(dst,opts)));
 }catch(e){error=e.message}finally{if(token)try{await Stage.cancel(token)}catch(e){error??=e.message}src?.close();dst?.close();let failures=[];for(const n of [sn,dn])try{await S.drop(n)}catch(e){failures.push(e.message)}let remaining=null;try{remaining=(await indexedDB.databases()).filter(x=>x.name?.startsWith(S.DB+'.test.stream.trace.')||x.name?.startsWith(S.DB+'.test.stage.test.')).length}catch(e){failures.push(e.message)}report.cleanup={remaining,failures};tests.push({name:'Archive tracée : nettoyage des bases de ce test',ok:remaining===0&&!failures.length});}
 return {bank:'CORE-SIM6C',mode:'simulation',tests,passed:tests.filter(t=>t.ok).length,total:tests.length,expected:EXPECTED,ok:!error&&!signal?.aborted&&tests.length===EXPECTED&&tests.every(t=>t.ok),error,report};
}
