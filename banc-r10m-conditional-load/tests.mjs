import {conditionalBounds} from './conditional.mjs';
function runNewTests(){
 const p={rest:50,threshold:150,max:180};
 const g=(timerMs=600000,qualifiedSeconds=594,reserveNumerator=77220)=>({sessions:1,timerMs,qualifiedSeconds,observedSeconds:qualifiedSeconds,reserveNumerator});
 const make=(groups={},i=41)=>({zone:'Europe/Paris',confirmedDays:0,activePrescription:false,rows:Array.from({length:43},(_,j)=>({date:new Date(Date.parse('2026-12-15T00:00:00Z')+(j-42)*86400000).toISOString().slice(0,10),dayClosed:false,status:j===42?'today-open':j===i&&Object.keys(groups).length?'recorded-unconfirmed':'unknown',sessionsSeen:j===i?Object.values(groups).reduce((s,g)=>s+g.sessions,0):0,coverageGroups:j===i?groups:{}}))});
 const get=(groups,i)=>conditionalBounds(make(groups,i),p),near=(a,b)=>Math.abs(a-b)<1e-9;
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 check('Mode conditionnel à 99 % : intervalle 4,95 à 5,05 au lieu de 0 à 10',()=>{let r=get({'road/conditional-candidate':g()}).rows[41];return near(r.lower,4.95)&&near(r.upper,5.05)&&r.strictLower===0&&r.strictUpper===10&&r.narrower});
 check('Mode provisoire : même calcul sous hypothèse explicite',()=>{let r=get({'road/provisional-interior':g()}).rows[41];return near(r.lower,4.95)&&r.groups['road/provisional-interior'].conditional});
 check('Mode strict inchangé',()=>{let r=get({'road/strict':g()}).rows[41];return r.lower===r.strictLower&&r.upper===r.strictUpper&&!r.narrower&&r.conditionalSeconds===0});
 check('Durée déclarée seule : aucune mesure inventée',()=>{let r=get({'road/declared-only':g(600000,0,0)}).rows[41];return r.lower===0&&r.upper===10&&r.acceptedSeconds===0});
 check('Durée inconnue : borne supérieure indisponible',()=>{let r=get({'road/conditional-candidate':g(null)}).rows[41];return near(r.lower,4.95)&&r.upper===null&&r.coverage===null});
 check('Jour absent : aucun repos présumé',()=>{let r=get({}).rows[41];return r.lower===null&&r.upper===null});
 check('Groupes mixtes : mesures acceptées sans double comptage',()=>{let r=get({'road/strict':g(),'indoor/conditional-candidate':g()}).rows[41];return near(r.lower,9.9)&&near(r.upper,10.1)&&r.acceptedSeconds===1188&&r.conditionalSeconds===594});
 check('Couverture conditionnelle de 99 % calculée sur la durée connue',()=>get({'road/conditional-candidate':g()}).rows[41].coverage===.99);
 check('Jour actuel exclu des fenêtres',()=>get({'road/conditional-candidate':g()},42).windows.every(w=>w.recordedDays===0&&w.lower===null));
 check('Fenêtres : pas de moyenne complète sans calendrier confirmé',()=>get({'road/conditional-candidate':g()}).windows.every(w=>w.recordedDays===1&&near(w.lower,4.95)&&near(w.upper,5.05)&&w.completeDailyMean===null));
 check('Durée zéro sans couverture inventée',()=>get({'road/strict':g(0,0,0)}).rows[41].coverage===null);
 check('Mesure hors durée refusée par le contrôle indépendant',()=>reject(()=>get({'road/conditional-candidate':g(1000)})));
 check('Numérateur invalide refusé',()=>reject(()=>get({'road/conditional-candidate':g(600000,594,999999)})));
 check('Aucune promotion, aucun score ni prescription, source inchangée',()=>{let q=make({'road/conditional-candidate':g()}),s=JSON.stringify(q),r=conditionalBounds(q,p);return s===JSON.stringify(q)&&r.strictUnchanged&&!r.calendarConfirmed&&!r.imputed&&!r.fitnessEstimated&&!r.fatigueEstimated&&!r.recoveryEstimated&&!r.activePrescription});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export {runNewTests};
