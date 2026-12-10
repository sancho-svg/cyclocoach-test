import * as S from './h6g3g6-core-sim4e5-store.mjs';
import * as P from './h6g3g6-core-sim4e5-package.mjs';
import * as R from './h6g3g6-core-sim4e5-staged.mjs';
import * as B from './h6g3g6-core-sim4e5-blocks.mjs';
import {storageStatus} from './h6g3g6-core-sim4e5-security.mjs';
export const LEVELS=Object.freeze([100000,500000,1000000,3000000,5000000]);
export const PREFIX=S.DB+'.test.capacity.';
const PASS='CycloCoach-Test-2026-A', MIB=1024*1024, SESSION=18000;
const check=s=>{if(s?.aborted)throw Error('Essai annulé')};
const assert=(ok,m)=>{if(!ok)throw Error(m)};
export function budget(n,status){assert(Number.isSafeInteger(n)&&n>=1&&n<=5000000,'Volume hors limite');const required=64*MIB+1500*n;const available=Number.isFinite(status?.quota)&&Number.isFinite(status?.usage)?Math.max(0,status.quota-status.usage):null;return {required,available,allowed:available!==null&&available>=required,heuristic:true}}
export function expected(n,session=SESSION){assert(Number.isSafeInteger(n)&&n>=1&&n<=5000000,'Volume hors limite');assert(Number.isSafeInteger(session)&&session>=1&&session<=SESSION,'Durée fictive invalide');const a=Math.ceil(n/session);return {meta:1,activities:a,plans:a,events:2*a,samples:n}}
export function synthetic(id,offset,n,activity){return S.demoRows(id,offset,n).map((r,i)=>{const j=offset+i+activity*SESSION;return {...r,heart:105+(j*17%52),cadence:75+(j*13%26),grade:(j*7%121)/10-3}})}
const equal=(a,b)=>B.STORES.every(k=>a[k]===b[k]);
// Called only under the E4B exclusive work lock. Never deletes the work database or other versions.
export async function cleanup(){const names=(await indexedDB.databases()).map(x=>x.name).filter(n=>typeof n==='string'&&(n.startsWith(PREFIX)||n.startsWith(S.DB+'.test.stage.test.')));for(const n of names)await S.drop(n);return names.length}
export async function runCapacity(n,{signal,progress=()=>{},estimate=storageStatus,allowSmall=false}={}){
 assert(LEVELS.includes(n)||(allowSmall&&Number.isSafeInteger(n)&&n>=1&&n<=10000),'Palier non autorisé');check(signal);
 const begin=performance.now(), before=await estimate(), plan=budget(n,before), session=allowSmall?600:SESSION, expectedCounts=expected(n,session), timing={}, snapshots={before}, names=[], dbs=[];let token=null, outcome, error;
 assert(plan.allowed,'Espace estimé insuffisant ou indisponible : essai non lancé');
 let lastProgress=null;const update=async(phase,done,total,subphase=phase)=>{check(signal);lastProgress={phase,subphase,done,total};await progress(lastProgress);check(signal)};
 const step=async(phase,fn)=>{const t=performance.now();await update(phase,0,n);const v=await fn();timing[phase]=Math.round(performance.now()-t);snapshots[phase]=await estimate();return v};
 const open=async role=>{const name=PREFIX+role+'.'+S.uid();names.push(name);const d=await S.open(name);dbs.push(d);return d};
 const reopen=async d=>{d.close();const q=await S.open(d.name);dbs.push(q);return q};
 const rowTotal=Object.values(expectedCounts).reduce((a,b)=>a+b,0);const reportBlocks=phase=>p=>update(phase,p.rows,rowTotal);const detail=phase=>p=>update(phase,p.done,p.total??rowTotal,p.subphase);
 try{
  let src=await open('source');let m=await S.state(src);
  await step('generation',async()=>{let written=0;for(let a=0;written<n;a++){check(signal);m=await S.start(src,m.revision);const len=Math.min(session,n-written);for(let i=0;i<len;i+=1000){check(signal);const count=Math.min(1000,len-i);m=await S.append(src,m.revision,m.active,synthetic(m.active,i,count,a));written+=count;await update('generation',written,n)}m=await S.finish(src,m.revision,m.active);if(a%10===0){const st=await estimate();assert(Number.isFinite(st.quota)&&Number.isFinite(st.usage)&&st.quota-st.usage>=32*MIB,'Espace restant insuffisant')}}});
  src=await reopen(src);assert(equal(await S.counts(src),expectedCounts),'Comptage source incorrect');
  const pkg=await step('sauvegarde',()=>P.create(src,PASS,PASS,{signal,progress:reportBlocks('sauvegarde'),detail:detail('sauvegarde')}));
  assert(equal(pkg.metrics.counts,expectedCounts)&&pkg.metrics.complete,'Sauvegarde incomplète');
  let dst=await open('target');token=await step('preparation',()=>R.preview(dst,pkg.blob,PASS,{signal,detail:detail('preparation')}));
  assert(Object.values(await S.counts(dst)).every(x=>x===0),'Écriture avant confirmation');
  const restored=await step('restauration',()=>R.restore(dst,token,true,{signal,progress:reportBlocks('restauration')}));token=null;
  assert(restored.restored&&restored.temporaryRemoved,'Restauration ou nettoyage temporaire non confirmé');
  dst=await reopen(dst);
  const scan=await step('relecture',()=>B.scan(dst,{signal,progress:reportBlocks('relecture')}));
  assert(equal(scan.counts,expectedCounts)&&scan.chainEnd===pkg.metrics.chainEnd&&scan.manifestSha256===pkg.metrics.manifestSha256&&scan.revision===pkg.metrics.revision&&scan.rawBytes===pkg.metrics.rawBytes&&scan.complete,'Historique restauré différent');
  const state=await S.state(src);assert(state.revision===pkg.metrics.revision&&state.active===null&&equal(await S.counts(src),expectedCounts),'Source modifiée');
  check(signal);outcome={counts:scan.counts,blocks:scan.blocks,rows:scan.rows,revision:scan.revision,chainEnd:scan.chainEnd,manifestSha256:scan.manifestSha256,rawBytes:scan.rawBytes,compressedBytes:pkg.metrics.compressedBytes,fileBytes:pkg.blob.size,maxRows:scan.maxRows,maxRawBytes:scan.maxRawBytes,reopened:true,sourceUnchanged:true,complete:true};
 }catch(e){error=String(e.message??e)}finally{
  const failures=[];try{await progress({phase:"nettoyage",subphase:"Suppression des bases temporaires",done:0,total:names.length});}catch{}if(token)try{await R.cancel(token)}catch(e){failures.push(String(e.message))}for(const d of dbs)try{d.close()}catch(e){failures.push(String(e.message))}let removed=0;for(const name of names)try{await S.drop(name);removed++;try{await progress({phase:"nettoyage",subphase:"Suppression des bases temporaires",done:removed,total:names.length})}catch{}}catch(e){failures.push(String(e.message))}
  let remaining=null;try{remaining=(await indexedDB.databases()).filter(x=>names.includes(x.name)||x.name?.startsWith(S.DB+'.test.stage.test.')).length}catch(e){failures.push(String(e.message))}
  const cleaned=remaining===0&&failures.length===0;snapshots.after=await estimate();
  return {bank:'CORE-SIM4E5',mode:'simulation',date:new Date().toISOString(),requestedSamples:n,ok:!error&&!!outcome&&cleaned,cancelled:!!signal?.aborted,error:error??(cleaned?null:'Nettoyage incomplet'),durationMs:Math.round(performance.now()-begin),budget:plan,timingMs:timing,storage:snapshots,cleanup:{cleaned,remaining,failures},result:outcome??null,memoryMeasured:false,lastProgress};
 }
}
