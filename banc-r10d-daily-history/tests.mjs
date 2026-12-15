import {dailyEntries,verifyDaily,publicDaily} from './daily.mjs';
function runNewTests(){
 const base='2026-12-15',end=Date.parse(base+'T00:00:00Z')/86400000,p={rest:50,threshold:150,max:180};
 const entry=(i=1,kind='road',mode='strict',sec=60,num=7800)=>({day:end-i,kind,mode,result:{files:1,declaredTimerMs:60000,heartSeconds:sec,inRangeSeconds:sec,reserveNumerator:num,zoneSeconds:{belowRest:0,aboveMax:0}}});
 const get=a=>dailyEntries(a,p,base),reject=f=>{try{f();return false}catch{return true}};
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 check('Charge R8N : une minute à 50 % donne 0,5 minute équivalente',()=>get([entry()]).series[41].groups['road/strict'].equivalentMinutes===.5);
 check('Plusieurs séances le même jour additionnées',()=>get([entry(),entry()]).series[41].groups['road/strict'].equivalentMinutes===1);
 check('Jour sans FIT inconnu, jamais repos',()=>get([]).series.every(d=>d.status==='unknown'&&!d.dayClosed));
 check('Jour courant conservé mais non clôturé',()=>{let x=get([entry(0)]).series.at(-1);return x.status==='activities-recorded'&&!x.dayClosed});
 check('42 jours précédents et aujourd’hui ; borne exacte',()=>{let x=get([entry(42),entry(43)]);return x.series.length===43&&x.series[0].status==='activities-recorded'&&x.older===1&&x.activities===2});
 check('Route et intérieur séparés',()=>Object.keys(get([entry(),entry(1,'indoor')]).series[41].groups).length===2);
 check('Modes temporels non mélangés',()=>Object.keys(get([entry(),entry(1,'road','provisional-interior')]).series[41].groups).length===2);
 check('Données partielles : aucune extrapolation',()=>{let x=get([entry(1,'road','strict',30,3900)]).series[41].groups['road/strict'];return x.equivalentMinutes===.25&&x.coverage===50});
 check('Absence de FC : charge indisponible',()=>get([entry(1,'road','declared-only',0,0)]).series[41].groups['road/declared-only'].equivalentMinutes===null);
 check('Date future refusée',()=>reject(()=>get([entry(-1)])));
 check('Numérateur incohérent refusé',()=>reject(()=>get([entry(1,'road','strict',60,15601)])));
 check('Mode déclaré sans chronomètre : charge interdite',()=>reject(()=>get([entry(1,'road','declared-only')])));
 check('Profil invalide refusé',()=>reject(()=>dailyEntries([],{rest:150,threshold:100,max:180},base)));
 check('Diagnostic sans date, charge ou profil individuel',()=>{const x=JSON.stringify(publicDaily(get([entry()])));return !x.includes(base)&&!x.includes('equivalentMinutes')&&!x.includes('reserveNumerator')&&!x.includes('profile')});
 check('Aucune récupération ou prescription déduite',()=>{let x=get([entry()]);return !x.fitnessEstimated&&!x.fatigueEstimated&&!x.recoveryEstimated&&!x.activePrescription&&!x.historyComplete});
 check('Source inchangée',()=>{const a=[entry()],s=JSON.stringify(a);get(a);return s===JSON.stringify(a)});
 check('Concordance des agrégats R8N',()=>{const d=get([entry()]);return verifyDaily(d,{indexSport:{all:{road:{strict:{qualifiedSeconds:60,equivalentMinutes:.5,coveragePercent:100}}}},indexHistory:{coverage:{all:{road:{strict:{files:1}}}}}})});
 check('Divergence R8N refusée',()=>reject(()=>verifyDaily(get([entry()]),{indexSport:{all:{road:{strict:{qualifiedSeconds:60,equivalentMinutes:.7,coveragePercent:100}}}},indexHistory:{coverage:{all:{road:{strict:{files:1}}}}}})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export {runNewTests};