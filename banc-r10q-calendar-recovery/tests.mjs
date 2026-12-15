import {recoveryPlan,recoverEmpty} from './recovery.mjs';
import {canonicalLedger,encodeBackup,decodeBackup} from '../banc-r10p-calendar-backup/backup.mjs';
import {emptyLedger,PREFIX,openLedger,readLedger,writeLedger,dropFixture,dayInventory} from '../banc-r10o-local-confirmations/ledger.mjs';
function runPureTests(){
 const base=['a'.repeat(64),'b'.repeat(64)],s={zone:'Europe/Paris',asOf:'2026-12-15',source:[...base,'c'.repeat(64)],days:{'2026-12-13':[],'2026-12-14':['x'],'2026-12-15':[]}};
 const saved={...emptyLedger(),revision:1,records:[{date:'2026-12-13',confirmedAsOf:s.asOf,base,tokens:[],attestation:'all-cycling-sessions-recorded-in-local-days'},{date:'2026-12-14',confirmedAsOf:s.asOf,base,tokens:['x'],attestation:'all-cycling-sessions-recorded-in-local-days'}]};
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 check('Journal vierge et preuves concordantes : restauration admissible',()=>recoveryPlan(saved,emptyLedger(),s).eligible);
 check('Journal identique : aucune écriture',()=>{let p=recoveryPlan(saved,saved,s);return p.status==='identical'&&!p.eligible&&p.writes===0});
 check('Journal existant différent : aucun écrasement',()=>recoveryPlan(saved,{...saved,revision:2},s).status==='existing-journal');
 check('Journal vidé volontairement : pas de résurrection automatique',()=>recoveryPlan(saved,{...emptyLedger(),revision:2},s).status==='existing-journal');
 check('Sauvegarde vide : pas de restauration',()=>recoveryPlan({...emptyLedger(),revision:1},emptyLedger(),s).status==='empty-backup');
 check('Import rétroactif : sauvegarde non admissible',()=>recoveryPlan(saved,emptyLedger(),{...s,days:{...s.days,'2026-12-13':['new']}}).status==='source-unverified');
 check('Archive de base différente : refus',()=>recoveryPlan(saved,emptyLedger(),{...s,source:['d'.repeat(64),...s.source.slice(1)]}).stale===2);
 check('Jour hors fenêtre : restauration intégrale refusée',()=>{let p=recoveryPlan(saved,emptyLedger(),{...s,days:{'2026-12-14':['x'],'2026-12-15':[]}});return p.unverifiable===1&&!p.eligible});
 check('Sources intactes et aucune autorisation implicite',()=>{let a=JSON.stringify([saved,s]);return recoveryPlan(saved,emptyLedger(),s).writes===0&&a===JSON.stringify([saved,s])});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export async function runNewTests(){
 const checks=runPureTests().checks,check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const name=PREFIX+'recovery-'+crypto.randomUUID(),source=['a'.repeat(64),'b'.repeat(64),'c'.repeat(64)],asOf='2026-12-15',s=dayInventory({source,manifest:{schema:'R8F-private-manifest-v1',activities:[]}},Date.parse(asOf+'T12:00:00Z')),saved={...emptyLedger(),revision:1,records:['2026-12-12','2026-12-13'].map(date=>({date,confirmedAsOf:asOf,base:source.slice(0,2),tokens:[],attestation:'all-cycling-sessions-recorded-in-local-days'}))};let db,copy;
 try{
 await check('Sauvegarde fictive vérifiée avant restauration',async()=>{db=await openLedger(name);copy=await decodeBackup(await encodeBackup(saved));return canonicalLedger(copy)===canonicalLedger(saved)});
 await check('Sans action explicite : aucune écriture',async()=>await reject(()=>recoverEmpty(db,copy,s))&&(await readLedger(db)).revision===0);
 await check('Annulation atomique : base vierge conservée',async()=>await reject(()=>recoverEmpty(db,copy,s,{explicit:true,abortForTest:true}))&&(await readLedger(db)).revision===0);
 await check('Deux restaurations simultanées : une seule écriture',async()=>{let r=await Promise.all([recoverEmpty(db,copy,s,{explicit:true}),recoverEmpty(db,copy,s,{explicit:true})]);return r.filter(x=>x.written).length===1});
 await check('Réouverture : journal restauré exactement',async()=>{db.close();db=await openLedger(name);return canonicalLedger(await readLedger(db))===canonicalLedger(copy)});
 await check('Restauration divergente refusée sans écrasement',async()=>await reject(()=>recoverEmpty(db,{...copy,revision:2},s,{explicit:true}))&&canonicalLedger(await readLedger(db))===canonicalLedger(copy));
 await check('Répétition identique sans écriture',async()=>!(await recoverEmpty(db,copy,s,{explicit:true})).written);
 }finally{db?.close();await check('Nettoyage de la base fictive uniquement',async()=>{await dropFixture(name);return true})}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}