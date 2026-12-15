import {validateLedger,emptyLedger,applyLedger,currentProof,PREFIX,openFixture,dropFixture,readFixture,writeFixture} from './store.mjs';
import {qualifyDays} from '../banc-r10e-calendar/calendar.mjs';
function runPureTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const source=['a'.repeat(64),'b'.repeat(64),'c'.repeat(64)],asOf='2026-12-15',cmd=(x={})=>({action:'confirm',expectedRevision:0,source,asOf,attestation:'all-training-recorded-in-utc-days',ranges:[{from:'2026-12-10',to:'2026-12-14'}],...x}),get=()=>applyLedger(emptyLedger(),cmd());
 check('Confirmation groupée : cinq dates enregistrables',()=>get().records.length===5&&get().revision===1);
 check('Réouverture logique le lendemain sans nouvelle saisie',()=>currentProof(get(),source,'2026-12-16').validDays===5);
 check('Source modifiée : confirmations anciennes mises en réserve',()=>{let p=currentProof(get(),['d'.repeat(64),...source.slice(1)],asOf);return p.validDays===0&&p.staleDays===5&&p.proof===null});
 check('Retour en arrière de date : confirmation non applicable',()=>currentProof(get(),source,'2026-12-14').validDays===0);
 check('Confirmation sans attestation refusée',()=>reject(()=>applyLedger(emptyLedger(),cmd({attestation:null}))));
 check('Jour courant non clôturable',()=>reject(()=>applyLedger(emptyLedger(),cmd({ranges:[{from:asOf,to:asOf}]}))));
 check('Révision périmée refusée',()=>reject(()=>applyLedger(get(),cmd())));
 check('Répétition exacte : aucune nouvelle révision',()=>{let l=get();return applyLedger(l,cmd({expectedRevision:1}))===l});
 check('Révocation ciblée sans suppression des autres jours',()=>{let l=applyLedger(get(),cmd({expectedRevision:1,action:'revoke',ranges:[{from:'2026-12-12',to:'2026-12-12'}]}));return l.records.length===4&&l.revision===2});
 check('Reconfirmation après changement de catalogue',()=>{let s=['d'.repeat(64),...source.slice(1)],l=applyLedger(get(),cmd({expectedRevision:1,source:s}));return currentProof(l,s,asOf).validDays===5&&l.revision===2});
 check('Sortie de fenêtre : aucune réutilisation hors 42 jours',()=>currentProof(get(),source,'2027-02-01').validDays===0);
 check('Journal altéré : dates dupliquées refusées',()=>{let l=get();l.records.push(l.records[0]);return reject(()=>validateLedger(l))});
 check('Périodes chevauchantes refusées',()=>reject(()=>applyLedger(emptyLedger(),cmd({ranges:[{from:'2026-12-10',to:'2026-12-12'},{from:'2026-12-12',to:'2026-12-14'}]}))));
 check('Sources et commandes préservées',()=>{let l=emptyLedger(),c=cmd(),s=JSON.stringify([l,c]);applyLedger(l,c);return JSON.stringify([l,c])===s});
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}
export async function runNewTests(){
 const checks=runPureTests().checks,check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const name=PREFIX+crypto.randomUUID(),source=['a'.repeat(64),'b'.repeat(64),'c'.repeat(64)],asOf='2026-12-15',cmd={action:'confirm',expectedRevision:0,source,asOf,attestation:'all-training-recorded-in-utc-days',ranges:[{from:'2026-12-10',to:'2026-12-14'}]};let db;
 try{
 await check('Base non fictive interdite',()=>reject(()=>openFixture('real')));
 await check('Journal initial vide',async()=>{db=await openFixture(name);return (await readFixture(db)).revision===0});
 await check('Annulation transactionnelle : aucune confirmation écrite',async()=>await reject(()=>writeFixture(db,cmd,{abortForTest:true}))&&(await readFixture(db)).records.length===0);
 await check('Confirmation persistante et relecture après fermeture',async()=>{await writeFixture(db,cmd);db.close();db=await openFixture(name);let l=await readFixture(db);return l.revision===1&&currentProof(l,source,'2026-12-16').validDays===5});
 await check('Deux écritures concurrentes : une seule acceptée',async()=>{const c={...cmd,expectedRevision:1,action:'revoke',ranges:[{from:'2026-12-12',to:'2026-12-12'}]},d={...c,ranges:[{from:'2026-12-13',to:'2026-12-13'}]};const r=await Promise.allSettled([writeFixture(db,c),writeFixture(db,d)]);return r.filter(x=>x.status==='fulfilled').length===1&&(await readFixture(db)).records.length===4});
 await check('Raccordement réel au qualificateur R10E, données fictives',async()=>{const l=await readFixture(db),p=currentProof(l,source,asOf),series=Array.from({length:43},(_,i)=>({date:new Date(Date.parse(asOf+'T00:00:00Z')+(i-42)*86400000).toISOString().slice(0,10),status:'unknown',dayClosed:false,groups:{}}));const q=qualifyDays({reference:'archived-current-profile-retrospective',dayBasis:'activity-start-UTC',todayIncluded:true,series},source,p.proof);return q.confirmedDays===4&&q.rows.filter(x=>x.status==='confirmed-rest').length===4&&q.recent.mean===null});
 }finally{db?.close();await check('Nettoyage exclusivement fictif',async()=>{await dropFixture(name);return true})}
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}