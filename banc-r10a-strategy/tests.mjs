import {runTests as prior} from '../banc-r9s-history/tests.mjs';
import {rank,admit,week,publicResult} from './decision.mjs';
export function fixture(){
 const source=['a','b','c'].map(x=>x.repeat(64)),periods={};
 for(const n of ['7','28','42','all'])periods[n]=Object.fromEntries(['road','indoor','virtual'].map(k=>[k,Object.fromEntries(['strict','provisional-interior','conditional-candidate','declared-only'].map(m=>[m,{files:k==='road'&&m==='strict'?1:0,declaredTimerMs:k==='road'&&m==='strict'?3600000:0,heartSeconds:k==='road'&&m==='strict'?3600:0,qualifiedSeconds:k==='road'&&m==='strict'?3600:0,coveragePercent:k==='road'&&m==='strict'?100:null}]))]));
 const evidence=Object.fromEntries(['strict','provisional-interior','conditional-candidate'].map(m=>[m,{pairedFine:0,pairedGeneral:0,indoorDriftComparableRides:0,indoorPower60MinRides:0}]));
 return {head:{schema:'R9K-head-v1',catalog:source},context:{schema:'R9A-coach-context-v1',source,asOf:'2026-12-15',anchor:'2026-12-15',ageDays:0,currentDayAligned:true,periodBasis:'archived-anchor-not-current-calendar',periods,evidence,permissions:{prescription:false,recovery:false,gridChange:false,learning:false,powerTransferToRoad:false},readOnly:true},summary:{context:{activities:1}}};
}
export function runNewTests(){
 const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=f=>{try{f();return false}catch{return true}};
 const r=fixture(),base={asOf:'2026-12-15',date:'2026-12-15',environment:'road',weather:'safe',goal:'cadence',available:true,previousPlanned:false,pain:false,fatigue:2},p=x=>rank(r,{...base,...x});
 check('Provenance R9S et compte exact',()=>admit(r,base.asOf).activities===1);
 check('Permission de prescription falsifiée refusée',()=>reject(()=>admit({...r,context:{...r.context,permissions:{...r.context.permissions,prescription:true}}},base.asOf)));
 check('Empreinte divergente refusée',()=>reject(()=>admit({...r,head:{...r.head,catalog:[]}},base.asOf)));
 check('Date et couverture incohérentes refusées',()=>{const bad=fixture();bad.context.periods['7'].road.strict.coveragePercent=20;return reject(()=>admit(bad,base.asOf))&&reject(()=>admit(r,'2026-12-16'))});
 check('Objectif cadence sans changement de grille',()=>{const x=p({});return x.selected.id==='cadence'&&!x.gridChangeAuthorized&&!x.completePrescription});
 check('Objectif endurance : choix distinct',()=>p({goal:'endurance'}).selected.id==='endurance');
 check('Douleur ou fatigue élevée : repos',()=>p({pain:true}).selected.id==='rest'&&p({fatigue:8}).selected.id==='rest');
 check('Ressenti absent ou fatigue modérée : prudence',()=>p({fatigue:null,pain:null}).selected.id==='recovery'&&p({fatigue:5}).selected.id==='recovery');
 check('Météo dangereuse : pas de roulage extérieur',()=>p({weather:'unsafe'}).selected.id==='rest'&&p({weather:'unsafe',environment:'indoor'}).selected.id==='cadence');
 check('Météo ou environnement inconnu : pas de sortie présumée sûre',()=>p({weather:'unknown'}).selected.id==='rest'&&p({environment:'unknown'}).selected.id==='rest');
 check('Indisponibilité : aucun rattrapage',()=>p({available:false}).selected.id==='rest');
 check('Jour consécutif : option prudente',()=>p({previousPlanned:true}).selected.id==='recovery');
 check('Historique ancien : aucune récupération ni forme déduite',()=>{const q=fixture();q.context.anchor='2026-12-10';q.context.ageDays=5;q.context.currentDayAligned=false;const x=rank(q,base);return x.selected.id==='recovery'&&!x.context.recoveryEstimated&&!x.context.fitnessChangeInferred});
 check('Deux semaines : choix des jours seulement, durée autonome',()=>{const x=week(r,{...base,environment:'indoor',dates:['2026-12-15','2026-12-16','2026-12-27']});return x.plans.length===3&&x.plans[0].selected.minutes===45&&x.plans[1].selected.id==='recovery'&&x.automaticDuration&&!x.activated});
 check('Pas de transfert du ressenti au futur ni de dates passées',()=>reject(()=>p({date:'2026-12-16'}))&&reject(()=>week(r,{...base,dates:['2026-12-14']}))&&reject(()=>week(r,{...base,dates:['2026-12-15','2026-12-15']})));
 check('Choix et alternatives expliqués, historique inchangé',()=>{const before=JSON.stringify(r),x=p({});return x.alternatives.length===2&&x.selected.reason.length>0&&JSON.stringify(r)===before});
 check('Diagnostic sans dates individuelles ni empreintes ni score',()=>{const x=publicResult(p({})),s=JSON.stringify(x);return !s.includes(r.context.source[0])&&!s.includes(base.date)&&!x.historyComplete&&!x.learningAuthorized&&!x.activated});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
