import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {KEYS,empty,change,summarize,REAL,PREFIX,openJournal,readJournal,writeJournal,dropFixture} from './journal.mjs';
function runPureTests(){
 const now=Date.parse('2026-12-15T12:00:00Z'),date=localDay(now),f={fatigue:'high',legs:'heavy',sleep:'poor',stress:'unknown',health:'usual'},cmd=(x={})=>({action:'save',date,expectedRevision:0,explicit:true,feel:f,...x}),save=()=>change(empty(),cmd(),now);
 const checks=[],check=(name,fn)=>{try{checks.push({name,ok:fn()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=fn=>{try{fn();return false}catch{return true}};
 check('Journal vide : aucun état présumé',()=>summarize(empty(),now).today===null&&summarize(empty(),now).periods[0].fields.fatigue.unknown===7);
 check('Enregistrement explicite et date locale',()=>save().records[0].date===date&&save().revision===1);
 check('Sans action explicite : refus',()=>reject(()=>change(empty(),cmd({explicit:false}),now)));
 check('Date passée ou future : refus',()=>reject(()=>change(empty(),cmd({date:'2026-12-14'}),now))&&reject(()=>change(empty(),cmd({date:'2026-12-16'}),now)));
 check('Tous les champs inconnus : aucun enregistrement',()=>reject(()=>change(empty(),cmd({feel:Object.fromEntries(KEYS.map(k=>[k,'unknown']))}),now)));
 check('Champ inconnu et valeur invalide refusés',()=>reject(()=>change(empty(),cmd({feel:{...f,fatigue:8}}),now))&&reject(()=>change(empty(),cmd({feel:{...f,secret:'x'}}),now)));
 check('Correction du jour sans doublon',()=>{let j=change(save(),cmd({expectedRevision:1,feel:{...f,fatigue:'low'}}),now+1000);return j.records.length===1&&j.records[0].feel.fatigue==='low'&&j.revision===2});
 check('Révision concurrente périmée refusée',()=>reject(()=>change(save(),cmd(),now)));
 check('Le lendemain : pas de transfert du ressenti',()=>summarize(save(),now+86400000).today===null&&summarize(save(),now+86400000).periods[0].fields.fatigue.counts.high===1);
 check('Deux journées distinctes conservées',()=>{let j=change(save(),cmd({date:localDay(now+86400000),expectedRevision:1}),now+86400000);return j.records.length===2&&summarize(j,now+86400000).periods[0].fields.fatigue.counts.high===2});
 check('Ressenti partiel : dénominateurs séparés',()=>{let p=summarize(save(),now).periods[0];return p.fields.fatigue.known===1&&p.fields.stress.known===0&&p.fields.stress.unknown===7});
 check('Suppression explicite du jour seulement',()=>{let j=change(save(),cmd({action:'remove',expectedRevision:1}),now);return j.records.length===0&&j.revision===2});
 check('Retour en arrière de l’horloge refusé',()=>reject(()=>summarize(save(),now-1)));
 check('Sources intactes et aucun score physiologique',()=>{let j=save(),a=JSON.stringify(j),s=summarize(j,now);return a===JSON.stringify(j)&&!s.currentStateInferred&&!s.scoreComputed&&!s.activePrescription});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export async function runNewTests(){
 const checks=runPureTests().checks,check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const name=PREFIX+crypto.randomUUID(),now=Date.parse('2026-12-15T12:00:00Z'),date=localDay(now),feel={fatigue:'high',legs:'heavy',sleep:'poor',stress:'unknown',health:'usual'},cmd={action:'save',date,expectedRevision:0,explicit:true,feel};let db;
 try{
 await check('Base fictive initialement vide',async()=>{db=await openJournal(name);return (await readJournal(db)).records.length===0});
 await check('Transaction annulée sans écriture',async()=>await reject(()=>writeJournal(db,cmd,{now:()=>now,abortForTest:true}))&&(await readJournal(db)).revision===0);
 await check('Deux écritures concurrentes : une seule acceptée',async()=>{let a=await Promise.allSettled([writeJournal(db,cmd,{now:()=>now}),writeJournal(db,cmd,{now:()=>now})]);return a.filter(x=>x.status==='fulfilled').length===1});
 await check('Persistance après fermeture et réouverture',async()=>{db.close();db=await openJournal(name);return summarize(await readJournal(db),now).today.feel.fatigue==='high'});
 await check('Suppression explicite puis réouverture',async()=>{await writeJournal(db,{...cmd,action:'remove',expectedRevision:1},{now:()=>now});db.close();db=await openJournal(name);return (await readJournal(db)).records.length===0&&(await readJournal(db)).revision===2});
 await check('Suppression de la base réelle interdite',()=>reject(()=>dropFixture(REAL)));
 }finally{db?.close();await check('Nettoyage fictif uniquement',async()=>{await dropFixture(name);return true})}
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}