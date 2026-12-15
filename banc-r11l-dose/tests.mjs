import {durationScenario,publicScenario} from './scenario.mjs';
const now=Date.parse('2026-12-15T12:00:00Z');
const p=candidate=>({candidate,activePrescription:false,provisional:true,minutes:null,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false});
function stats(a){const s=[...a].sort((a,b)=>a-b),n=s.length;return {sessions:n,distinctDates:n,medianDeclaredMinutes:n>=3?(n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2):null,minDeclaredMinutes:n?s[0]:null,maxDeclaredMinutes:n?s[n-1]:null,totalDeclaredMinutes:n?s.reduce((a,b)=>a+b,0):null}}
const r=(a=[75,75,75],b=[85,85,85,85],c=[85,85,85])=>({schema:'R11I-duration-reference-v1',asOf:'2026-12-15',source:'R10O-verified-catalog-tokens',timeBasis:'declared-FIT-timer-not-strict-reconstruction',activePrescription:false,toleranceEstablished:false,sampleIncompletePossible:true,todayExcluded:true,crossMidnightCountedOnce:true,windows:[a,[...a,...b],[...a,...b,...c]].map((values,i)=>({days:[7,28,42][i],confirmedDays:0,completeCalendar:false,byKind:{road:stats(values),indoor:stats([]),virtual:stats([])}}))});
export function runScenarioTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const get=(k='endurance',ref=r(),env='road',today=0)=>durationScenario(p(k),ref,env,today,now);
 check('R11L : stop/review/unavailable inchangés',()=>['stop','review','unavailable'].every(k=>get(k).status==='blocked'&&get(k).scenarioMinutes===null));
 check('R11L : repos sans phase',()=>get('rest',null).scenarioMinutes===0&&get('rest',null).phases.length===0);
 check('R11L : aucune seconde séance',()=>get('cadence',r(),'road',1).status==='blocked');
 check('R11L : environnement inconnu bloqué',()=>get('endurance',r(),'unknown').status==='blocked');
 check('R11L : pas de transfert route vers intérieur',()=>get('endurance',r(),'indoor').status==='insufficient');
 check('R11L : référence absente distincte de zéro',()=>get('endurance',null).scenarioMinutes===null);
 check('R11L : plafonds expérimentaux différenciés',()=>get('recovery').scenarioMinutes===30&&get('cadence').scenarioMinutes===60&&get('endurance').scenarioMinutes===75);
 check('R11L : arrondi inférieur',()=>get('endurance',r([73,73,73])).scenarioMinutes===70);
 check('R11L : 28 jours insuffisants même avec 42 jours disponibles',()=>get('endurance',r([75],[85],[85,85,85])).status==='insufficient');
 check('R11L : durée courte non arrondie vers le haut',()=>get('endurance',r([18,18,18],[18,18,18],[18])).status==='insufficient');
 check('R11L : trois phases positives et somme exacte',()=>['recovery','cadence','endurance'].every(k=>{let x=get(k);return x.phases.length===3&&x.phases.every(p=>p.minutes>0)&&x.phases.reduce((s,p)=>s+p.minutes,0)===x.scenarioMinutes}));
 check('R11L : date et provenance vérifiées',()=>reject(()=>get('endurance',{...r(),asOf:'2026-12-14'}))&&reject(()=>get('endurance',{...r(),source:'unknown'})));
 check('R11L : médiane incohérente refusée',()=>{let x=r();x.windows[0].byKind.road.medianDeclaredMinutes=999;return reject(()=>get('endurance',x))});
 check('R11L : prescription active ou famille réservée refusée',()=>reject(()=>durationScenario({...p('endurance'),activePrescription:true},r(),'road',0,now))&&reject(()=>get('threshold')));
 check('R11L : aucune estimation ni valeur privée exportée',()=>{let x=get(),a=publicScenario(x);return !x.toleranceEstablished&&!x.activePrescription&&!x.changeGrid&&!a.individualDurationPrescribed&&!a.privateDurationValuesExported&&!JSON.stringify(a).includes('75')});
 check('R11L : aucune mutation',()=>{let x=r(),s=JSON.stringify(x);get('endurance',x);return s===JSON.stringify(x)});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
