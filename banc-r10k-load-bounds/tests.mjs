import {loadBounds} from './bounds.mjs';
function runNewTests(){
 const p={rest:50,threshold:150,max:180},span=260;
 const g=(t=600000,s=540,num=70200)=>({sessions:1,timerMs:t,qualifiedSeconds:s,observedSeconds:s,reserveNumerator:num});
 const make=(groups={},i=41)=>({zone:'Europe/Paris',confirmedDays:0,activePrescription:false,rows:Array.from({length:43},(_,j)=>({date:new Date(Date.parse('2026-12-15T00:00:00Z')+(j-42)*86400000).toISOString().slice(0,10),dayClosed:false,status:j===42?'today-open':j===i&&Object.keys(groups).length?'recorded-unconfirmed':'unknown',sessionsSeen:j===i?Object.values(groups).reduce((s,g)=>s+g.sessions,0):0,coverageGroups:j===i?groups:{}}))});
 const get=(groups,i)=>loadBounds(make(groups,i),p),near=(a,b)=>Math.abs(a-b)<1e-10;
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 check('90 % de couverture stricte : 4,5 à 5,5 minutes équivalentes',()=>{let r=get({'road/strict':g()}).rows[41];return near(r.lower,4.5)&&near(r.upper,5.5)&&near(r.width,1)});
 check('100 % de couverture : bornes identiques',()=>{let r=get({'road/strict':g(600000,600,78000)}).rows[41];return r.lower===5&&r.upper===5});
 check('FC absente : 0 à durée totale, aucune valeur imputée',()=>{let r=get({'road/strict':g(600000,0,0)}).rows[41];return r.lower===0&&r.upper===10&&r.groups['road/strict'].observed===null});
 check('Mode provisoire : mesure affichée, aucune preuve stricte',()=>{let r=get({'road/provisional-interior':g()}).rows[41];return r.lower===0&&r.upper===10&&r.strictSeconds===0&&r.groups['road/provisional-interior'].observed===4.5});
 check('Modes distincts : agrégation prudente',()=>{let r=get({'road/strict':g(),'indoor/conditional-candidate':g()}).rows[41];return near(r.lower,4.5)&&near(r.upper,15.5)&&Object.keys(r.groups).length===2});
 check('Chronomètre inconnu : pas de borne haute finie',()=>{let r=get({'road/strict':g(null)}).rows[41];return r.lower===4.5&&r.upper===null&&r.width===null});
 check('Aucune activité : charge inconnue, pas de repos',()=>{let r=get({}).rows[41];return r.lower===null&&r.upper===null&&!r.completeCalendar});
 check('Jour en cours exclu des fenêtres closes',()=>{let r=get({'road/strict':g()},42);return r.rows[42].todayOpen&&r.windows.every(w=>w.recordedDays===0&&w.recordedLower===null)});
 check('Sommes 7/28/42 jours limitées aux séances enregistrées',()=>{let r=get({'road/strict':g()});return r.windows.every(w=>w.recordedDays===1&&w.recordedLower===4.5&&w.recordedUpper===5.5&&w.completeDailyMean===null&&w.unknownCalendarDays===w.days)});
 check('Une durée inconnue bloque la borne haute cumulée',()=>get({'road/strict':g(null)}).windows.every(w=>w.recordedUpper===null));
 check('Temps connu nul : bornes nulles numériquement, pas de repos confirmé',()=>{let r=get({'road/strict':g(0,0,0)}).rows[41];return r.lower===0&&r.upper===0&&!r.completeCalendar});
 check('Durée insuffisante refusée',()=>reject(()=>get({'road/strict':g(1000)})));
 check('Numérateur hors référence refusé',()=>reject(()=>get({'road/strict':g(600000,540,span*540+1)})));
 check('Mode déclaré sans mesures : borne maximale du chronomètre',()=>{let r=get({'road/declared-only':g(600000,0,0)}).rows[41];return r.lower===0&&r.upper===10});
 check('Inventaire incohérent refusé',()=>{let a=make({'road/strict':g()});a.rows[41].sessionsSeen=2;return reject(()=>loadBounds(a,p))});
 check('Calendrier ou autorisation divergents refusés',()=>{let a=make();a.rows[41].date=a.rows[40].date;return reject(()=>loadBounds(a,p))&&reject(()=>loadBounds({...make(),activePrescription:true},p))});
 check('Aucune modification des sources, ni estimation physiologique',()=>{let a=make({'road/strict':g()}),s=JSON.stringify(a),r=loadBounds(a,p);return s===JSON.stringify(a)&&!r.imputed&&!r.statisticalConfidenceInterval&&!r.fitnessEstimated&&!r.fatigueEstimated&&!r.recoveryEstimated&&!r.activePrescription});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export {runNewTests};
