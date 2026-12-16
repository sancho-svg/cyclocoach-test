import {deriveGuidedForecast,publicSummary} from './budget.mjs';
import {fixture} from '../banc-r14o-protocoles-guides/tests.mjs';
import {anticipateRecovery} from '../banc-r15b-charge-previsionnelle/forecast.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const make=(theme='effort-recovery')=>{const a=fixture(theme);return {mode:'simulation',input:a,cardiac:{source:'simulation-fixture',profileRevision:a.profile.revision,rest:60,threshold:150,max:180},classification:{source:'simulation-fixture',profileRevision:a.profile.revision,themeId:theme,sessionId:a.sessionId,intensity:'demanding'},date:'2026-12-20',planId:'budget-A'}};
 const run=(a=make())=>deriveGuidedForecast(a),reject=f=>{try{f();return false}catch{return true}},near=(a,b)=>Math.abs(a-b)<1e-8;
 test('budget calculé à partir de la durée réelle du protocole et réserve FC',()=>{const r=run();return r.scheduledMinutes===18&&near(r.ceilingBudget,12)&&r.forecast.upper===r.ceilingBudget});
 test('budget cible inférieur au plafond prévu',()=>{const r=run();return r.mixedTargetBudget<r.ceilingBudget&&r.phases.every(x=>x.targetBudget===null||x.targetBudget<=x.ceilingBudget)});
 test('cadence seule ne produit pas une FC supposée',()=>{const r=run(make('progressive-cadence'));return r.phases.some(p=>p.metric==='cadence'&&p.targetBudget===null)&&!r.actualLoadEstimated});
 test('budget inexploité non compté comme travail prévu',()=>run().unallocatedMinutes===22);
 test('révision cardiaque étrangère refusée',()=>{const a=make();a.cardiac.profileRevision='obsolete';return reject(()=>run(a))});
 test('plafond au-dessus de FC max refusé',()=>{const a=make();a.cardiac.max=135;a.cardiac.threshold=125;return reject(()=>run(a))});
 test('classification étrangère refusée',()=>{const a=make();a.classification.sessionId='other';return reject(()=>run(a))});
 test('date différente du rendez-vous refusée',()=>{const a=make();a.date='2026-12-21';return reject(()=>run(a))});
 test('calendrier compatible avec budget prévisionnel calculé',()=>{const f=run().forecast,now=Date.parse('2026-12-20T12:00:00Z'),d=i=>new Date(now+i*86400000).toISOString().slice(0,10);const trend={rows:Array.from({length:43},(_,i)=>({date:d(i-42),closed:i<42,strictLower:i%2===0?20:0,strictUpper:i%2===0?20:0,recordedSessions:i%2===0?1:0}))},planning={asOf:d(0),restModel:'R14Z-v1',simulation:true,activePrescription:false,plannedSlots:2,removedCandidates:0,rows:Array.from({length:3},(_,i)=>({date:d(i),editable:true,status:'available',slot:i%2===0?'candidate':'available-not-selected',reasons:[]}))};const r=anticipateRecovery({mode:'simulation',planning,trend,forecast:[f],now});return r.rows[0].forecastStatus==='provisional-budget-reviewed'&&r.rows[2].slot==='coach-rest'});
 test('aucune prévision de charge effectivement réalisée',()=>{const r=run();return r.conditionalOnCompliance&&!r.actualLoadBoundProven&&!r.actualLoadEstimated&&!r.exerciseClearance});
 test('sources intactes, diagnostic sans valeurs',()=>{const a=make(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&!JSON.stringify(publicSummary(r)).includes('ceilingBudget')&&!r.persisted});
 test('mode réel refusé',()=>reject(()=>run({...make(),mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
