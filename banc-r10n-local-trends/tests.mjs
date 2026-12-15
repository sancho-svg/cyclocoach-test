import {localTrends} from './trends.mjs';
function runNewTests(){
 const base='2026-12-15',date=i=>new Date(Date.parse(base+'T00:00:00Z')+(i-42)*86400000).toISOString().slice(0,10),src=['a'.repeat(64),'b'.repeat(64),'c'.repeat(64)];
 const make=()=>{const rows=Array.from({length:43},(_,i)=>({date:date(i),todayOpen:i===42,recordedSessions:1,strictLower:0,strictUpper:20,lower:i>=35?9:4,upper:i>=35?11:6}));return [{schema:'R10M-conditional-load-v1',strictUnchanged:true,calendarConfirmed:false,imputed:false,activePrescription:false,rows},{zone:'Europe/Paris',asOf:base,rows:rows.map(r=>({date:r.date,dayClosed:false,overlaps:1}))}]};
 const proof=(ranges=[{from:date(0),to:date(41)}])=>({schema:'R10N-local-confirmation-v1',zone:'Europe/Paris',asOf:base,source:src,attestation:'all-cycling-sessions-recorded-in-local-days',ranges});
 const get=(a=make(),p=null)=>localTrends(...a,src,p),rest=(a,i)=>{Object.assign(a[0].rows[i],{recordedSessions:0,strictLower:null,strictUpper:null,lower:null,upper:null});a[1].rows[i].overlaps=0;};
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 check('Calendrier non confirmé : aucune tendance complète',()=>{let r=get();return r.confirmedDays===0&&r.comparison35.direction==='unknown'&&r.periods.recent.meanLower===null&&r.periods.recent.recordedLower===63});
 check('42 jours locaux confirmés : moyennes bornées',()=>{let r=get(make(),proof());return r.confirmedDays===42&&r.periods.recent.meanLower===9&&r.periods.recent.meanUpper===11&&r.periods.previous35.meanLower===4&&r.periods.previous35.meanUpper===6});
 check('Hausse robuste dans le scénario conditionnel',()=>{let r=get(make(),proof());return r.comparison35.direction==='higher'&&r.comparison35.differenceLower===3&&r.comparison35.differenceUpper===7});
 check('Comparaison stricte indépendante : intervalles chevauchants',()=>get(make(),proof()).strictComparison35.direction==='overlap');
 check('Baisse robuste',()=>{let a=make();for(let i=35;i<42;i++){a[0].rows[i].lower=1;a[0].rows[i].upper=2}return get(a,proof()).comparison35.direction==='lower'});
 check('Chevauchement : pas de hausse ou baisse imposée',()=>{let a=make();for(let i=35;i<42;i++){a[0].rows[i].lower=5;a[0].rows[i].upper=7}return get(a,proof()).comparison35.direction==='overlap'});
 check('Repos cycliste seulement après attestation',()=>{let a=make();rest(a,41);return get(a).rows[41].lower===null&&get(a,proof()).rows[41].status==='confirmed-no-cycling'&&get(a,proof()).rows[41].upper===0});
 check('Durée inconnue bloque la borne haute mais conserve la basse',()=>{let a=make();a[0].rows[41].strictUpper=null;a[0].rows[41].upper=null;let r=get(a,proof());return r.rows[41].status==='confirmed-unbounded'&&r.periods.recent.meanLower===9&&r.periods.recent.meanUpper===null&&r.comparison35.direction==='unknown'});
 check('Aujourd’hui toujours exclu',()=>{let a=make();a[0].rows[42].lower=19;a[0].rows[42].upper=20;let r=get(a,proof());return r.rows[42].status==='today-open'&&r.periods.recent.meanUpper===11});
 check('Fenêtres 7, 28, 42 et références disjointes 21, 35 jours',()=>{let p=get(make(),proof()).periods;return p.recent.days===7&&p.medium.days===28&&p.long.days===42&&p.previous21.days===21&&p.previous35.days===35});
 check('Une journée non confirmée empêche la moyenne complète',()=>{let r=get(make(),proof([{from:date(0),to:date(40)}]));return r.periods.recent.confirmedDays===6&&r.periods.recent.meanLower===null});
 check('Confirmation UTC antérieure non transférée',()=>reject(()=>get(make(),{...proof(),zone:'UTC'})));
 check('Changement de source invalide la confirmation',()=>reject(()=>get(make(),{...proof(),source:['d'.repeat(64),...src.slice(1)]})));
 check('Attestation et date de consultation obligatoires',()=>reject(()=>get(make(),{...proof(),attestation:null}))&&reject(()=>get(make(),{...proof(),asOf:date(41)})));
 check('Confirmation aujourd’hui ou chevauchement refusés',()=>reject(()=>get(make(),proof([{from:date(42),to:date(42)}])))&&reject(()=>get(make(),proof([{from:date(0),to:date(2)},{from:date(2),to:date(3)}]))));
 check('Inventaire local divergent refusé',()=>{let a=make();a[1].rows[0].overlaps=2;return reject(()=>get(a))});
 check('Bornes conditionnelles hors strict refusées',()=>{let a=make();a[0].rows[0].upper=21;return reject(()=>get(a))});
 check('Aucune écriture, aucun score physiologique, aucune prescription',()=>{let a=make(),p=proof(),s=JSON.stringify([a,p]),r=get(a,p);return s===JSON.stringify([a,p])&&r.cyclingOnly&&!r.imputed&&!r.persisted&&!r.fitnessEstimated&&!r.fatigueEstimated&&!r.recoveryEstimated&&!r.activePrescription});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export {runNewTests};
