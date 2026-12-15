import {inspectMemoryBackup,restoreMemory} from './restore-r10z.mjs';
import {inspectMemory,attachMemory,writeMemory} from './memory-r10y.mjs';
import {emptyLedger,addTrial,encodeBackup,dropFixture,PREFIX} from '../banc-r10w-solutions/ledger.mjs';
const now=Date.parse('2026-12-15T12:00:00Z'),date='2026-12-15',record={id:'fixture-trial',action:'cadence-observe',context:{environment:'road',goal:'cadence',terrain:'grade-5-6'},date:'2026-12-12',outcome:'improved',quality:'comparable'};
const base=()=>({date,report:{verified:true,journalReadVerified:true,privateValuesExported:false}});
const fixture=()=>addTrial(emptyLedger(),{explicit:true,expectedRevision:0,record},now);
export async function runRestoreTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const opts={now:()=>now,active:()=>true},text=await encodeBackup(fixture(),now),s=attachMemory(base(),emptyLedger(),now);
 await check('R10Z : aperçu de sauvegarde sans écriture',async()=>{let p=await inspectMemoryBackup(s,text,opts);return p.status==='eligible'&&p.records===1&&!p.persisted&&s.memory.records.length===0});
 await check('R10Z : sauvegarde identique reconnue',async()=>(await inspectMemoryBackup(attachMemory(base(),fixture(),now),text,opts)).status==='identical');
 await check('R10Z : mémoire non vierge et autre sauvegarde refusées',async()=>{let l=addTrial(emptyLedger(),{explicit:true,expectedRevision:0,record:{...record,outcome:'worse'}},now);return (await inspectMemoryBackup(attachMemory(base(),l,now),text,opts)).status==='refused'});
 await check('R10Z : fichier altéré refusé',()=>reject(()=>inspectMemoryBackup(s,text.replace('improved','worse'),opts)));
 await check('R10Z : date changée refusée',()=>reject(()=>inspectMemoryBackup(s,text,{...opts,now:()=>now+86400000})));
 const name=PREFIX+'restore-ui-'+crypto.randomUUID(),opt={...opts,name};
 try{
 let a=await inspectMemory(base(),opt),ticket=await inspectMemoryBackup(a,text,opt);
 await check('R10Z IDB : aucune restauration sans accord',async()=>await reject(()=>restoreMemory(a,text,ticket,opt))&&(await inspectMemory(base(),opt)).memory.revision===0);
 await check('R10Z IDB : fichier différent même nombre et révision refusé',async()=>{const l=addTrial(emptyLedger(),{explicit:true,expectedRevision:0,record:{...record,outcome:'worse'}},now),other=await encodeBackup(l,now);return await reject(()=>restoreMemory(a,other,ticket,{...opt,explicit:true}))&&(await inspectMemory(base(),opt)).memory.revision===0});
 await check('R10Z IDB : restauration réelle et relecture',async()=>{a=await restoreMemory(a,text,ticket,{...opt,explicit:true});return a.memory.revision===1&&a.memory.records[0].id===record.id&&a.report.solutionValuesExported===false});
 await check('R10Z IDB : répétition identique sans écriture',async()=>{let p=await inspectMemoryBackup(a,text,opt),b=await restoreMemory(a,text,p,{...opt,explicit:true});return b.memory.revision===a.memory.revision});
 await check('R10Z IDB : ancien ticket refusé après correction',async()=>{let p=await inspectMemoryBackup(a,text,opt);a=await writeMemory(a,{action:'correct',id:record.id,outcome:'unchanged',quality:'comparable',expectedRevision:1,explicit:true},opt);return await reject(()=>restoreMemory(a,text,p,{...opt,explicit:true}))&&(await inspectMemory(base(),opt)).memory.records[0].outcome==='unchanged'});
 await check('R10Z IDB : suppression volontaire non annulée par ancienne sauvegarde',async()=>{a=await writeMemory(a,{action:'remove',id:record.id,expectedRevision:2,explicit:true},opt);return (await inspectMemoryBackup(a,text,opt)).status==='refused'&&a.memory.revision===3});
 }finally{await dropFixture(name)}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
