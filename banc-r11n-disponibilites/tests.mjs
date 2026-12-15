import {horizon,emptyAvailability,validateAvailability,availabilityView,setAvailability,publicAvailability,openAvailability,readAvailability,writeAvailability,dropFixture,REAL,PREFIX} from './availability.mjs';
const now=Date.parse('2026-12-15T12:00:00Z'),later=Date.parse('2026-12-21T12:00:00Z'),chosen=['2026-12-15','2026-12-17','2026-12-20','2026-12-22'];
const cmd=(selected=chosen,rev=0,asOf='2026-12-15')=>({selected,expectedRevision:rev,asOf,explicit:true}),add=(l=emptyAvailability(),c=cmd(),at=now)=>setAvailability(l,c,at),reject=f=>{try{f();return false}catch{return true}};
export function runAvailabilityTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 check('R11N : semaine civile lundi à dimanche et suivante',()=>{let h=horizon(now);return h.monday==='2026-12-14'&&h.days.length===14&&h.days.at(-1).date==='2026-12-27'&&h.days.filter(x=>x.editable).length===13});
 check('R11N : date locale Paris près de minuit',()=>horizon(Date.parse('2026-12-15T23:30:00Z')).asOf==='2026-12-16');
 check('R11N : aucune disponibilité inventée',()=>availabilityView(emptyAvailability(),now).days.every(d=>d.status==='unknown'&&d.minutes===null));
 check('R11N : sélection des jours seulement',()=>{let l=add(),v=availabilityView(l,now);return v.days.filter(d=>d.status==='available').map(d=>d.date).join()===chosen.join()&&v.days.every(d=>d.candidate===null&&d.minutes===null)});
 check('R11N : non sélectionné distinct de jour inconnu et de repos',()=>{let v=availabilityView(add(),now);return v.days[0].status==='unknown'&&v.days[2].status==='unavailable'&&!v.confirmedRestInferred});
 check('R11N : zéro jour disponible explicite',()=>publicAvailability(add(emptyAvailability(),cmd([])),now).availableDays===0&&publicAvailability(add(emptyAvailability(),cmd([])),now).unknownDays===0);
 check('R11N : jour passé, hors fenêtre et doublon refusés',()=>[['2026-12-14'],['2026-12-28'],[chosen[0],chosen[0]]].every(a=>reject(()=>add(emptyAvailability(),cmd(a)))));
 check('R11N : confirmation et révision nécessaires',()=>reject(()=>add(emptyAvailability(),{...cmd(),explicit:false}))&&reject(()=>add(add(),cmd())));
 check('R11N : date de saisie périmée refusée',()=>reject(()=>add(emptyAvailability(),cmd(),later)));
 check('R11N : sauvegarde identique sans nouvelle révision',()=>{let l=add();return add(l,cmd(chosen,1))===l});
 check('R11N : semaine suivante conservée au changement de lundi',()=>{let v=availabilityView(add(),later);return v.days.find(d=>d.date==='2026-12-22').status==='available'&&v.days.find(d=>d.date==='2026-12-28').status==='unknown'});
 check('R11N : correction future préserve le passé',()=>{let l=add(),n=add(l,cmd(['2026-12-24'],1,'2026-12-21'),later);return n.days.find(d=>d.date==='2026-12-15').available&&!n.days.find(d=>d.date==='2026-12-22').available});
 check('R11N : diagnostic agrégé sans dates et sans prescription',()=>{let p=publicAvailability(add(),now);return p.availableDays===4&&p.unavailableDays===9&&p.unknownDays===0&&!p.selectionDatesExported&&!p.activePrescription&&!p.individualDurationPrescribed&&!JSON.stringify(p).includes('2026')});
 check('R11N : registre et commande inchangés',()=>{let l=emptyAvailability(),c=cmd(),s=JSON.stringify([l,c]);add(l,c);return JSON.stringify([l,c])===s});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export async function runAvailabilityStorageTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const name=PREFIX+crypto.randomUUID(),opt={now:()=>now};let db;
 try{db=await openAvailability(name);
 await check('R11N IDB : registre vierge',async()=>(await readAvailability(db)).revision===0);
 await check('R11N IDB : interruption sans écriture',async()=>await reject(()=>writeAvailability(db,cmd(),{...opt,active:()=>false}))&&(await readAvailability(db)).revision===0);
 await check('R11N IDB : concurrence contrôlée',async()=>{let x=await Promise.allSettled([writeAvailability(db,cmd(),opt),writeAvailability(db,cmd([]),opt)]);return x.filter(r=>r.status==='fulfilled').length===1&&(await readAvailability(db)).revision===1});
 await check('R11N IDB : relecture exacte après fermeture',async()=>{let x=await readAvailability(db);db.close();db=await openAvailability(name);return JSON.stringify(x)===JSON.stringify(await readAvailability(db))});
 await check('R11N IDB : suppression réelle interdite',()=>reject(()=>dropFixture(REAL)));
 }finally{db?.close();await dropFixture(name)}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
