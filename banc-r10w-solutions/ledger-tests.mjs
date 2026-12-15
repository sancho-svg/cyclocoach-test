import {emptyLedger,validateLedger,addTrial,backupText,encodeBackup,decodeBackup,restoreEmpty,openLedger,readLedger,saveTrial,restoreBackup,dropFixture,REAL,PREFIX} from './ledger.mjs';
import {solutionPreview} from './solutions.mjs';
const now=Date.parse('2026-12-15T12:00:00Z'),context={environment:'road',goal:'cadence',terrain:'grade-5-6'};
const record=(x={})=>({id:'trial1',action:'cadence-conditions',date:'2026-12-12',context:{...context},outcome:'unchanged',quality:'comparable',...x});
const cmd=(record,expectedRevision=0,explicit=true)=>({record,expectedRevision,explicit});
const add=(l=emptyLedger(),r=record())=>addTrial(l,cmd(r,l.revision),now);
const rejects=async f=>{try{await f();return false}catch{return true}};
export async function runLedgerTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 await check('R10X : registre initial vide',()=>validateLedger(emptyLedger(),now).revision===0);
 await check('R10X : ajout volontaire et original intact',()=>{let a=emptyLedger(),r=record(),b=add(a,r);r.context.terrain='flat';return a.records.length===0&&b.revision===1&&b.records[0].context.terrain==='grade-5-6'});
 await check('R10X : confirmation explicite requise',()=>rejects(()=>addTrial(emptyLedger(),cmd(record(),0,false),now)));
 await check('R10X : révision périmée refusée',()=>rejects(()=>addTrial(add(),cmd(record({id:'b',date:'2026-12-13'})),now)));
 await check('R10X : répétition identique sans écriture',()=>{let l=add();return add(l)===l});
 await check('R10X : identifiant réutilisé avec résultat modifié refusé',()=>rejects(()=>add(add(),record({outcome:'improved'}))));
 await check('R10X : même date piste et contexte sous autre identifiant refusée',()=>rejects(()=>add(add(),record({id:'b'}))));
 await check('R10X : autre jour conservé',()=>{let l=add(add(),record({id:'b',date:'2026-12-13'}));return l.records.length===2&&l.revision===2});
 await check('R10X : autre pente le même jour distinguée',()=>add(add(),record({id:'b',context:{...context,terrain:'flat'}})).records.length===2);
 await check('R10X : observation courante ou future refusée',async()=>await rejects(()=>add(emptyLedger(),record({date:'2026-12-15'})))&&await rejects(()=>add(emptyLedger(),record({date:'2026-12-16'}))));
 await check('R10X : résultat non comparable non concluant seulement',()=>rejects(()=>add(emptyLedger(),record({quality:'uncertain',outcome:'improved'}))));
 await check('R10X : registre corrompu refusé',()=>rejects(()=>validateLedger({...add(),revision:0},now)));
 await check('R10X : ordre canonique et non mutation',()=>{let l=add(add(),record({id:'a',date:'2026-12-13'})),s=JSON.stringify(l);return JSON.parse(backupText(l,now)).records[0].id==='a'&&JSON.stringify(l)===s});
 await check('R10X : sauvegarde vérifiée et relue',async()=>{let l=add(),s=await encodeBackup(l,now);return backupText(await decodeBackup(s,now),now)===backupText(l,now)});
 await check('R10X : altération de sauvegarde refusée',async()=>{let b=JSON.parse(await encodeBackup(add(),now));b.payload=b.payload.replace('unchanged','improved');return rejects(()=>decodeBackup(JSON.stringify(b),now))});
 await check('R10X : sauvegarde avec champ supplémentaire refusée',async()=>{let b=JSON.parse(await encodeBackup(add(),now));b.extra=true;return rejects(()=>decodeBackup(JSON.stringify(b),now))});
 await check('R10X : restauration sur registre vierge',()=>{let s=add(),l=restoreEmpty(emptyLedger(),s,{explicit:true,expectedRevision:0},now);return backupText(l,now)===backupText(s,now)&&l!==s});
 await check('R10X : registre existant jamais écrasé',()=>rejects(()=>restoreEmpty(add(),add(emptyLedger(),record({outcome:'improved'})),{explicit:true,expectedRevision:1},now)));
 await check('R10X : restauration identique sans modification',()=>{let l=add();return restoreEmpty(l,add(),{explicit:true,expectedRevision:1},now)===l});
 await check('R10X : sauvegarde vide ne remplace rien',()=>rejects(()=>restoreEmpty(add(),emptyLedger(),{explicit:true,expectedRevision:1},now)));
 await check('R10X : historique relu influence uniquement la priorité d’observation',()=>{let p={candidate:'cadence',activePrescription:false,provisional:true,minutes:null,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false};let l=add(),r=solutionPreview(p,context,l.records,'2026-12-15');return r.options[0].id==='cadence-observe'&&!r.activePrescription&&!r.persisted});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export async function runStorageTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const options={now:()=>now},name=PREFIX+'ci-'+crypto.randomUUID(),other=PREFIX+'restore-'+crypto.randomUUID();
 let db=null,b=null;
 try{
 db=await openLedger(name);
 await check('R10X IDB : base vierge',async()=>(await readLedger(db,now)).records.length===0);
 await check('R10X IDB : transaction annulée sans effet',async()=>await rejects(()=>saveTrial(db,cmd(record()),{...options,abortForTest:true}))&&(await readLedger(db,now)).revision===0);
 await check('R10X IDB : arrêt avant écriture',async()=>await rejects(()=>saveTrial(db,cmd(record()),{...options,active:()=>false}))&&(await readLedger(db,now)).revision===0);
 await check('R10X IDB : deux écritures concurrentes même révision',async()=>{const r=await Promise.allSettled([saveTrial(db,cmd(record()),options),saveTrial(db,cmd(record({id:'b',date:'2026-12-13'})),options)]);return r.filter(x=>x.status==='fulfilled').length===1&&(await readLedger(db,now)).revision===1});
 await check('R10X IDB : réouverture et lecture exacte',async()=>{let old=await readLedger(db,now);db.close();db=await openLedger(name);return backupText(await readLedger(db,now),now)===backupText(old,now)});
 const saved=await encodeBackup(await readLedger(db,now),now);b=await openLedger(other);
 await check('R10X IDB : restauration réelle de fixture vide',async()=>{await restoreBackup(b,saved,{explicit:true,expectedRevision:0},options);return backupText(await readLedger(b,now),now)===backupText(await readLedger(db,now),now)});
 await check('R10X IDB : sauvegarde alternative ne remplace pas le registre',async()=>{const before=await readLedger(b,now),alt=await encodeBackup(add(emptyLedger(),record({id:'alt',date:'2026-12-10'})),now);return await rejects(()=>restoreBackup(b,alt,{explicit:true,expectedRevision:before.revision},options))&&backupText(await readLedger(b,now),now)===backupText(before,now)});
 await check('R10X IDB : refus de suppression réelle',()=>rejects(()=>dropFixture(REAL)));
 }finally{db?.close();b?.close();await dropFixture(name);await dropFixture(other)}
 await check('R10X IDB : fixtures supprimées',async()=>{const x=await openLedger(name);try{return (await readLedger(x,now)).revision===0}finally{x.close();await dropFixture(name)}});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
