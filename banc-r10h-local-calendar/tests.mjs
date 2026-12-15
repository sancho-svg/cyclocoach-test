import {localDay,localInventory} from './local.mjs';
function runNewTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const source=['a'.repeat(64),'b'.repeat(64),'c'.repeat(64)],now=Date.parse('2026-12-15T12:00:00Z'),epoch=631065600000;
 const a=(s,id='1',elapsed=3600000)=>({kind:'road',primary:{source:'coros',id:id.repeat(64)},reviewKey:JSON.stringify([(Date.parse(s)-epoch)/1000,elapsed,elapsed,1000,2,0,'road'])});
 const cat=(activities=[])=>({source,manifest:{schema:'R8F-private-manifest-v1',activities}});
 const get=(entries=[],n=now)=>localInventory(cat(entries),n),row=(r,d)=>r.rows.find(x=>x.date===d);
 check('Hiver : changement de jour à 23h UTC',()=>localDay(Date.parse('2026-12-14T23:00:00Z'))==='2026-12-15');
 check('Été : changement de jour à 22h UTC',()=>localDay(Date.parse('2026-07-14T22:00:00Z'))==='2026-07-15');
 check('Date locale distincte de la date UTC',()=>{let r=get([a('2026-12-13T23:15:00Z')]);return r.shiftedStarts===1&&row(r,'2026-12-14').starts===1&&row(r,'2026-12-13').starts===0});
 check('42 jours précédents et jour courant local',()=>{let r=get([],Date.parse('2026-12-14T23:30:00Z'));return r.asOf==='2026-12-15'&&r.rows.length===43&&r.rows[0].date==='2026-11-03'&&r.rows.at(-1).status==='today-open'});
 check('Jour sans fichier toujours inconnu',()=>get().rows.slice(0,42).every(r=>r.status==='unknown'&&!r.dayClosed));
 check('Passage de minuit : une séance, deux jours concernés',()=>{let r=get([a('2026-12-13T22:30:00Z')]);return r.activities===1&&r.crossMidnightActivities===1&&row(r,'2026-12-13').starts===1&&row(r,'2026-12-14').starts===0&&row(r,'2026-12-14').overlaps===1});
 check('Fin exactement à minuit : pas de chevauchement',()=>{let r=get([a('2026-12-13T22:00:00Z')]);return r.crossMidnightActivities===0&&row(r,'2026-12-14').overlaps===0});
 check('Passage à l’heure d’été : journée de 23 h',()=>localDay(Date.parse('2026-03-29T21:59:59Z'))==='2026-03-29'&&localDay(Date.parse('2026-03-29T22:00:00Z'))==='2026-03-30'&&Date.parse('2026-03-29T22:00:00Z')-Date.parse('2026-03-28T23:00:00Z')===23*3600000);
 check('Passage à l’heure d’hiver : journée de 25 h',()=>localDay(Date.parse('2026-10-25T22:59:59Z'))==='2026-10-25'&&localDay(Date.parse('2026-10-25T23:00:00Z'))==='2026-10-26'&&Date.parse('2026-10-25T23:00:00Z')-Date.parse('2026-10-24T22:00:00Z')===25*3600000);
 check('Heure répétée en octobre : deux séances distinctes',()=>{let r=get([a('2026-10-25T00:10:00Z','1',600000),a('2026-10-25T01:10:00Z','2',600000)],Date.parse('2026-10-26T12:00:00Z'));return row(r,'2026-10-25').starts===2&&r.activities===2});
 check('Séance de 24 h autour du passage été : trois jours possibles',()=>{let r=get([a('2026-03-28T22:30:00Z','1',86400000)],Date.parse('2026-03-31T12:00:00Z'));return r.rows.filter(x=>x.crossMidnight).length===3&&r.activities===1});
 check('Séance commencée avant fenêtre, chevauchement conservé',()=>{let r=get([a('2026-11-02T22:30:00Z')]);return r.startsBeforeWindow===1&&r.rows[0].overlaps===1&&r.rows[0].starts===0});
 check('Doublon primaire refusé',()=>reject(()=>get([a('2026-12-12T12:00:00Z'),a('2026-12-13T12:00:00Z')])));
 check('Séance future ou non terminée refusée',()=>reject(()=>get([a('2026-12-15T11:30:00Z')]))&&reject(()=>get([a('2026-12-16T12:00:00Z')])));
 check('Horodatage invalide refusé',()=>reject(()=>localDay(NaN)));
 check('Changement de mois et année civile',()=>localDay(Date.parse('2026-12-31T23:30:00Z'))==='2027-01-01');
 check('Aucune charge ventilée artificiellement ni repos déduit',()=>{let r=get([a('2026-12-13T22:30:00Z')]);return !r.chargeAllocated&&!r.fitnessEstimated&&!r.activePrescription&&r.confirmedDays===0&&r.rows.every(x=>!x.chargeAllocated)});
 check('Source intacte',()=>{let c=cat([a('2026-12-12T12:00:00Z')]),s=JSON.stringify(c);localInventory(c,now);return JSON.stringify(c)===s});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export {runNewTests};
