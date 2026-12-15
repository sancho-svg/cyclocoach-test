import {trainingContext} from './context.mjs';
function runNewTests(){
 const base=()=>({schema:'R10N-local-trends-v1',zone:'Europe/Paris',cyclingOnly:true,modelConditional:true,imputed:false,activePrescription:false,confirmedDays:42,rows:Array.from({length:43},(_,i)=>({status:i===42?'today-open':'confirmed-no-cycling',closed:i!==42,recordedSessions:0})),periods:Object.fromEntries([['recent',7],['medium',28],['long',42],['previous35',35]].map(([k,n])=>[k,{days:n,confirmedDays:n,recordedDays:2,meanLower:2,meanUpper:3,recordedLower:2*n,recordedUpper:3*n}])),comparison35:{direction:'equal',differenceLower:0,differenceUpper:0}});
 const feel={fatigue:'low',legs:'fresh',sleep:'good',stress:'low',health:'usual'},get=(t=base(),f=feel)=>trainingContext(t,f),checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 check('Ressenti favorable : aucun feu vert physiologique',()=>{let r=get();return r.caution==='no-reported-alert'&&!r.fitnessEstimated&&!r.recoveryEstimated});
 check('Douleur prioritaire sur tendance favorable',()=>get(base(),{...feel,legs:'pain'}).caution==='defer-intensity-review');
 check('Symptôme préoccupant : priorité de sécurité',()=>get(base(),{...feel,health:'warning',fatigue:'high'}).caution==='stop-and-seek-medical-help');
 check('Fatigue élevée même avec faible charge',()=>get(base(),{...feel,fatigue:'high'}).caution==='defer-intensity-review');
 check('Sommeil mauvais et jambes lourdes distincts',()=>{let r=get(base(),{...feel,sleep:'poor',legs:'heavy'});return r.flags.includes('poor-sleep-reported')&&r.flags.includes('heavy-legs-reported')&&r.caution==='review-before-intensity'});
 check('Stress élevé conservé séparément',()=>get(base(),{...feel,stress:'high'}).flags.includes('high-stress-reported'));
 check('Ressenti absent : aucune récupération présumée',()=>get(base(),{...feel,fatigue:'unknown'}).caution==='insufficient-context');
 check('Tendance hausse et bon ressenti : signal à examiner',()=>{let t=base();t.comparison35={direction:'higher',differenceLower:1,differenceUpper:2};return get(t).caution==='review-before-intensity'});
 check('Calendrier incomplet : aucune moyenne fictive',()=>{let t=base();t.confirmedDays=14;t.periods.recent={...t.periods.recent,confirmedDays:2,meanLower:null,meanUpper:null};t.comparison35={direction:'unknown',differenceLower:null,differenceUpper:null};return get(t).periods.recent.meanLower===null&&get(t).caution==='insufficient-context'});
 check('Chevauchement : pas de direction imposée',()=>{let t=base();t.comparison35={direction:'overlap',differenceLower:-1,differenceUpper:1};return get(t).caution==='insufficient-context'});
 check('Séance aujourd’hui prise en compte hors moyenne',()=>{let t=base();t.rows[42].recordedSessions=1;return get(t).flags.includes('activity-already-recorded-today')});
 check('Séance hier signalée sans conclure à la fatigue',()=>{let t=base();t.rows[41].recordedSessions=1;return get(t).flags.includes('activity-recorded-yesterday')&&!get(t).fatigueEstimated});
 check('Tendance sans calendrier complet refusée',()=>{let t=base();t.periods.long.confirmedDays=41;t.periods.long.meanLower=null;t.periods.long.meanUpper=null;return reject(()=>get(t))});
 check('Ressenti inventé ou valeur hors vocabulaire refusés',()=>reject(()=>get(base(),{...feel,fatigue:0}))&&reject(()=>get(base(),{...feel,extra:1})));
 check('Sources intactes ; aucun score, aucune prescription',()=>{let t=base(),s=JSON.stringify([t,feel]),r=get(t);return s===JSON.stringify([t,feel])&&!r.fitnessEstimated&&!r.fatigueEstimated&&!r.recoveryEstimated&&!r.activePrescription&&!r.persisted});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export {runNewTests};
