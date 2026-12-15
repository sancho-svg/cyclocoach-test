import {planSlots,publicPlanning} from './planning.mjs';
import {emptyAvailability,setAvailability,horizon} from '../banc-r11n-disponibilites/availability.mjs';
const now=Date.parse('2026-12-15T12:00:00Z'),DAY=86400000;
const hist=(offsets=[])=>({schema:'R10N-local-trends-v1',zone:'Europe/Paris',cyclingOnly:true,imputed:false,activePrescription:false,rows:Array.from({length:43},(_,i)=>({date:new Date(now+(i-42)*DAY).toISOString().slice(0,10),recordedSessions:offsets.includes(42-i)?1:0}))});
const all=horizon(now).days.filter(d=>d.editable).map(d=>d.date),a=(selected=all)=>setAvailability(emptyAvailability(),{asOf:'2026-12-15',expectedRevision:0,explicit:true,selected},now),regular=[2,4,6,9,11,13,16,18,20,23,25,27],get=(l=a(),t=hist(regular))=>planSlots(l,t,now),chosen=p=>p.rows.filter(r=>r.slot==='candidate');
export function runPlanningTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 check('R11Q : treize jours libres ne deviennent pas treize séances',()=>get().plannedSlots===6&&get().weeklyCap===3);
 check('R11Q : deux semaines civiles et pas de jours passés',()=>chosen(get()).every(d=>d.editable)&&[0,1].every(w=>chosen(get()).filter(d=>d.week===w).length<=3));
 check('R11Q : espacement y compris entre semaines',()=>chosen(get()).every((d,i,a)=>i===0||Date.parse(d.date)-Date.parse(a[i-1].date)>=2*DAY));
 check('R11Q : jours inconnus ou indisponibles jamais choisis',()=>get(emptyAvailability()).plannedSlots===0&&get(a([])).plannedSlots===0);
 check('R11Q : historique vide, pas de rythme inventé',()=>get(a(),hist()).plannedSlots===0);
 check('R11Q : fréquence descriptive faible, plafond réduit',()=>get(a(),hist([2,4,6,9])).weeklyCap===1);
 check('R11Q : plafond maximal même historique fréquent',()=>get(a(),hist(Array.from({length:28},(_,i)=>i+1))).weeklyCap===3);
 check('R11Q : activité aujourd’hui, pas de deuxième créneau ni lendemain',()=>{let x=get(a(),hist([...regular,0]));return x.rows.find(d=>d.today).slot==='already-recorded'&&!chosen(x).some(d=>d.date==='2026-12-16')});
 check('R11Q : activité hier compte dans semaine et empêche aujourd’hui',()=>{let x=get(a(),hist([...regular,1]));return chosen(x).filter(d=>d.week===0).length<=2&&!chosen(x).some(d=>d.today)});
 check('R11Q : pas de rattrapage si une seule date possible',()=>get(a(['2026-12-17'])).plannedSlots===1);
 check('R11Q : aucune durée ni famille future présumée',()=>get().rows.every(r=>r.candidate===null&&r.minutes===null&&r.requiresDayReview)&&!get().futureFeelingsInferred&&!get().confirmedRestInferred);
 check('R11Q : contexte périmé ou imputé refusé',()=>{let t=hist();t.rows[42].date='2026-12-14';return reject(()=>get(a(),t))&&reject(()=>get(a(),{...hist(),imputed:true}))});
 check('R11Q : diagnostic agrégé sans dates ou prescription',()=>{let p=publicPlanning(get());return p.plannedSlots===6&&!p.planningDatesExported&&!p.planningPrescribed&&!JSON.stringify(p).includes('2026')});
 check('R11Q : déterminisme et non mutation',()=>{let l=a(),t=hist(regular),s=JSON.stringify([l,t]);return JSON.stringify(get(l,t))===JSON.stringify(get(l,t))&&JSON.stringify([l,t])===s});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
