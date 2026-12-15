import {attachMemory,inspectMemory,memoryPreview,changeTrial,writeMemory} from './memory-r10y.mjs';
import {emptyLedger,addTrial,openLedger,readLedger,dropFixture,PREFIX,encodeBackup,restoreEmpty} from '../banc-r10w-solutions/ledger.mjs';
import {empty} from '../banc-r10s-wellbeing-journal/journal.mjs';
const now=Date.parse('2026-12-15T12:00:00Z'),date='2026-12-15';
const context={environment:'road',goal:'cadence',terrain:'grade-5-6'},feel={fatigue:'low',legs:'fresh',sleep:'good',stress:'low',health:'usual'};
const input={goal:'cadence',environment:'road',weather:'safe',confirmedNow:true,feel};
const record=(o={})=>({id:'trial1',action:'cadence-conditions',date:'2026-12-12',context:{...context},outcome:'unchanged',quality:'comparable',...o});
const base=()=>({date,journal:empty(),report:{verified:true,journalReadVerified:true,privateValuesExported:false,activePrescription:false},trend:{schema:'R10N-local-trends-v1',zone:'Europe/Paris',cyclingOnly:true,modelConditional:true,imputed:false,activePrescription:false,confirmedDays:42,rows:Array.from({length:43},(_,i)=>({date:new Date(Date.parse(date+'T00:00:00Z')+(i-42)*86400000).toISOString().slice(0,10),status:i===42?'today-open':'confirmed-no-cycling',closed:i!==42,recordedSessions:0})),periods:Object.fromEntries([['recent',7],['medium',28],['long',42],['previous35',35]].map(([k,n])=>[k,{days:n,confirmedDays:n,recordedDays:0,meanLower:0,meanUpper:0,recordedLower:null,recordedUpper:null}])),comparison35:{direction:'equal',differenceLower:0,differenceUpper:0}}});
const ledger=()=>addTrial(emptyLedger(),{record:record(),expectedRevision:0,explicit:true},now);
const state=(l=ledger())=>attachMemory(base(),l,now);
const correct=(o={})=>({action:'correct',id:'trial1',outcome:'improved',quality:'comparable',expectedRevision:1,explicit:true,...o});
const remove=(o={})=>({action:'remove',id:'trial1',expectedRevision:1,explicit:true,...o});
export async function runMemoryTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 await check('R10Y : lecture et compte, pas de valeur personnelle dans le rapport',()=>{let s=state();return s.report.solutionRecords===1&&s.report.solutionValuesExported===false&&!JSON.stringify(s.report).includes('trial1')&&!JSON.stringify(s.report).includes('unchanged')});
 await check('R10Y : aucun partage de référence avec le registre',()=>{let l=ledger(),s=state(l);s.memory.records[0].outcome='improved';return l.records[0].outcome==='unchanged'});
 await check('R10Y : contexte incomplet refusé',()=>reject(()=>attachMemory({...base(),report:{}},ledger(),now)));
 await check('R10Y : date périmée refusée',()=>reject(()=>attachMemory(base(),ledger(),now+86400000)));
 await check('R10Y : ancienne piste infructueuse dépriorisée par le coach réel',()=>{let r=memoryPreview(state(),input,context.terrain,now);return r.preview.candidate==='cadence'&&r.memory.options[0].id==='cadence-observe'&&!r.activePrescription});
 await check('R10Y : contexte de pente différent non extrapolé',()=>memoryPreview(state(),input,'flat',now).memory.options.every(x=>x.state==='not-yet-observed'));
 await check('R10Y : santé prioritaire',()=>{let r=memoryPreview(state(),{...input,feel:{...feel,health:'warning'}},context.terrain,now);return r.preview.candidate==='stop'&&r.memory.options.length===0});
 await check('R10Y : météo inconnue ou environnement inconnu bloquants',()=>{let a=memoryPreview(state(),{...input,weather:'unknown'},context.terrain,now),b=memoryPreview(state(),{...input,environment:'unknown'},context.terrain,now);return a.preview.candidate==='unavailable'&&a.memory.options.length===0&&b.preview.candidate==='unavailable'&&b.memory===null});
 await check('R10Y : correction volontaire conserve identité, contexte et original',()=>{let l=ledger(),a=changeTrial(l,correct(),now);return a.revision===2&&a.records[0].outcome==='improved'&&a.records[0].id==='trial1'&&l.records[0].outcome==='unchanged'&&JSON.stringify(a.records[0].context)===JSON.stringify(context)});
 await check('R10Y : correction sans changement ne réécrit pas',()=>{let l=ledger();return changeTrial(l,correct({outcome:'unchanged'}),now)===l});
 await check('R10Y : correction non confirmée ou périmée refusée',async()=>await reject(()=>changeTrial(ledger(),correct({explicit:false}),now))&&await reject(()=>changeTrial(ledger(),correct({expectedRevision:0}),now)));
 await check('R10Y : correction non comparable ne peut conclure',()=>reject(()=>changeTrial(ledger(),correct({quality:'uncertain'}),now)));
 await check('R10Y : suppression explicite conserve la révision non vierge',()=>{let a=changeTrial(ledger(),remove(),now);return a.records.length===0&&a.revision===2});
 await check('R10Y : restauration ancienne interdite après suppression',()=>reject(()=>restoreEmpty(changeTrial(ledger(),remove(),now),ledger(),{explicit:true,expectedRevision:2},now)));
 await check('R10Y : correction effectivement prise en compte',()=>{let s=state(changeTrial(ledger(),correct(),now));return memoryPreview(s,input,context.terrain,now).memory.options[0].id==='cadence-conditions'});
 const name=PREFIX+'bridge-'+crypto.randomUUID(),opts={name,now:()=>now,active:()=>true};
 try{
 let s=await inspectMemory(base(),opts);
 await check('R10Y IDB : lecture initiale sans observation inventée',()=>s.report.solutionRecords===0);
 await check('R10Y IDB : ajout confirmé puis relecture',async()=>{s=await writeMemory(s,{action:'add',record:record(),explicit:true,expectedRevision:0},opts);return s.memory.revision===1&&s.report.solutionRecords===1});
 await check('R10Y IDB : correction concurrente refusée sur ancien état',async()=>{const old=s;s=await writeMemory(s,correct(),opts);return s.memory.revision===2&&await reject(()=>writeMemory(old,correct({outcome:'worse'}),opts))});
 await check('R10Y IDB : interruption avant transaction',()=>reject(()=>writeMemory(s,remove({expectedRevision:2}),{...opts,active:()=>false})));
 await check('R10Y IDB : suppression et nouvelle lecture privée',async()=>{s=await writeMemory(s,remove({expectedRevision:2}),opts);const fresh=await inspectMemory(base(),opts);return s.memory.revision===3&&fresh.memory.revision===3&&fresh.report.solutionRecords===0});
 }finally{await dropFixture(name)}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
