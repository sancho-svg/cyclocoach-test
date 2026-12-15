import {dayInventory,emptyLedger,reconcile,applySelection,REAL,PREFIX,openLedger,readLedger,writeLedger,dropFixture} from './ledger.mjs';
import {localTrends} from '../banc-r10n-local-trends/trends.mjs';
function runPureTests(){
 const base='2026-12-15',now=Date.parse(base+'T12:00:00Z'),src=['a'.repeat(64),'b'.repeat(64),'c'.repeat(64)],next=[...src.slice(0,2),'d'.repeat(64)];
 const act=(date,id,h=12,elapsed=3600000)=>({kind:'road',primary:{source:'coros',id:id.repeat(64)},alternate:null,proof:'coros-only',reviewKey:JSON.stringify([(Date.parse(date+'T00:00:00Z')-631065600000)/1000+h*3600,elapsed,elapsed,1000,2,0,'road'])});
 const cat=(activities=[],source=src)=>({source,manifest:{schema:'R8F-private-manifest-v1',activities}});
 const old=dayInventory(cat([act('2026-12-12','1')]),now);
 const dates=['2026-12-11','2026-12-12','2026-12-13'],cmd=(x={})=>({expectedRevision:0,attestation:'all-cycling-sessions-recorded-in-local-days',asOf:base,source:src,dates,...x});
 const get=()=>applySelection(emptyLedger(),old,cmd()),cur=(a=[],s=next,n=now)=>dayInventory(cat(a,s),n);
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 check('Confirmation groupée explicite',()=>get().records.length===3&&get().revision===1);
 check('Absence de sélection : aucune confirmation implicite',()=>applySelection(emptyLedger(),old,cmd({dates:[]})).records.length===0);
 check('Nouvelle activité aujourd’hui : confirmations conservées',()=>reconcile(get(),cur([act('2026-12-12','1'),act(base,'2',8)])).valid.length===3);
 check('Import rétroactif : une seule journée invalidée',()=>{let r=reconcile(get(),cur([act('2026-12-12','1'),act('2026-12-11','2')]));return r.valid.length===2&&r.stale[0]==='2026-12-11'});
 check('Minuit français : deux journées invalidées',()=>{let r=reconcile(get(),cur([act('2026-12-12','1'),act('2026-12-11','2',22.5,7200000)]));return r.stale.length===2});
 check('Nouvelle archive initiale : aucune réutilisation',()=>reconcile(get(),cur([act('2026-12-12','1')],['e'.repeat(64),...next.slice(1)])).valid.length===0);
 check('Réouverture le lendemain : confirmations valides',()=>reconcile(get(),cur([act('2026-12-12','1')],next,now+86400000)).valid.length===3);
 check('Révocation ciblée',()=>applySelection(get(),old,cmd({expectedRevision:1,dates:dates.slice(0,2)})).records.length===2);
 check('Répétition exacte : aucune écriture nécessaire',()=>{let l=get();return applySelection(l,old,cmd({expectedRevision:1}))===l});
 check('Jour courant, doublon et date hors fenêtre refusés',()=>[ [base],['2026-12-11','2026-12-11'],['2026-01-01']].every(dates=>reject(()=>applySelection(emptyLedger(),old,cmd({dates})))));
 check('Attestation et révision obligatoires',()=>reject(()=>applySelection(emptyLedger(),old,cmd({attestation:null})))&&reject(()=>applySelection(get(),old,cmd())));
 check('Catalogue changé entre affichage et confirmation refusé',()=>reject(()=>applySelection(emptyLedger(),cur([act('2026-12-12','1')]),cmd())));
 check('Preuve locale R10N, aucune migration UTC',()=>{let r=reconcile(get(),old);return r.proof.zone==='Europe/Paris'&&r.proof.ranges.length===3&&r.proof.schema==='R10N-local-confirmation-v1'});
 check('Sources intactes',()=>{let l=get(),before=JSON.stringify([l,old]);reconcile(l,old);return JSON.stringify([l,old])===before});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export async function runNewTests(){
 const checks=runPureTests().checks,check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const name=PREFIX+crypto.randomUUID(),source=['a'.repeat(64),'b'.repeat(64),'c'.repeat(64)],asOf='2026-12-15',s=dayInventory({source,manifest:{schema:'R8F-private-manifest-v1',activities:[]}},Date.parse(asOf+'T12:00:00Z')),cmd={expectedRevision:0,attestation:'all-cycling-sessions-recorded-in-local-days',asOf,source,dates:['2026-12-12','2026-12-13']};let db;
 try{
 await check('Journal fictif initial vide',async()=>{db=await openLedger(name);return (await readLedger(db)).revision===0});
 await check('Annulation transactionnelle',async()=>await reject(()=>writeLedger(db,s,cmd,{abortForTest:true}))&&(await readLedger(db)).records.length===0);
 await check('Conservation après fermeture et réouverture',async()=>{await writeLedger(db,s,cmd);db.close();db=await openLedger(name);return reconcile(await readLedger(db),s).valid.length===2});
 await check('Concurrence : une seule modification',async()=>{let a={...cmd,expectedRevision:1,dates:['2026-12-12']},b={...cmd,expectedRevision:1,dates:['2026-12-13']};return (await Promise.allSettled([writeLedger(db,s,a),writeLedger(db,s,b)])).filter(x=>x.status==='fulfilled').length===1&&(await readLedger(db)).records.length===1});
 await check('Raccordement au vrai calcul R10N sur données fictives',async()=>{const p=reconcile(await readLedger(db),s).proof,rows=Object.keys(s.days).map((date,i)=>({date,todayOpen:i===42,recordedSessions:0,strictLower:null,strictUpper:null,lower:null,upper:null})),inv={zone:s.zone,asOf,rows:rows.map(r=>({date:r.date,overlaps:0,dayClosed:false}))},c={schema:'R10M-conditional-load-v1',strictUnchanged:true,calendarConfirmed:false,imputed:false,activePrescription:false,rows};return localTrends(c,inv,source,p).confirmedDays===1});
 await check('Suppression de la base réelle interdite',()=>reject(()=>dropFixture(REAL)));
 }finally{db?.close();await check('Nettoyage fictif',async()=>{await dropFixture(name);return true})}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}