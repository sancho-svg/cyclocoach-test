import {examineConsecutiveDays,publicSummary} from './spacing.mjs';
import {input,journal} from '../banc-r14m-reservation/fixtures.mjs';
import {fixture} from '../banc-r14e-synthese-forme/load-fixture.mjs';
import {setAvailability} from '../banc-r11n-disponibilites/availability.mjs';
import {emptyLedger} from '../banc-r14a-rendez-vous/appointments.mjs';
function make(){
 const a=input(),date='2026-12-16',dates=['2026-12-16','2026-12-17','2026-12-18'],low=new Set([16,17,18,25,26,27]);
 a.state.trend=fixture(i=>i>=39?0:low.has(i)?10:i%2===0?20:0);
 a.journal=journal([25,24,23,16,15,14,0].map(n=>[n,{}]));
 a.ledger={...emptyLedger({historyVerified:true,lastAssessment:{date:'2026-07-01',kind:'reference-no-power'}}),revision:1,months:[{month:'2026-12',kind:'guided',state:'completed',date:'2026-12-01',reason:null,result:null}]};
 a.availability=setAvailability(a.availability,{asOf:date,expectedRevision:a.availability.revision,explicit:true,selected:dates},a.now);
 return {mode:'simulation',input:a,forecast:dates.map((date,i)=>({date,planId:'p'+i,source:'simulation-fixture',basis:'heart-reserve-equivalent-minutes-per-day',upper:8,intensity:'easy'}))};
}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=(a=make())=>examineConsecutiveDays(a);
 test('trois jours légers deviennent alternative seulement avec observations répétées',()=>{const r=run();return r.status==='alternative-only'&&r.base.summary.plannedSlots===2&&r.alternative.plannedSlots===3&&r.alternative.observedSequences>=2});
 test('deux jours peuvent aussi être examinés',()=>{const a=make();a.forecast.pop();a.input.availability=setAvailability(a.input.availability,{asOf:'2026-12-16',expectedRevision:a.input.availability.revision,explicit:true,selected:['2026-12-16','2026-12-17']},a.input.now);return run(a).status==='alternative-only'});
 test('aucune nouvelle prescription et réexamen chaque jour',()=>{const r=run();return !r.activePrescription&&!r.futureRecoveryInferred&&r.alternative.requiresReviewEachDay&&!r.alternative.selectedAutomatically});
 test('absence de données subjectives historiques ne justifie pas assouplissement',()=>{const a=make();a.input.journal=journal([[0,{}]]);return run(a).reason==='repeat-evidence-insufficient'});
 test('intensité exigeante exclut enchaînement',()=>{const a=make();a.forecast[1].intensity='demanding';return run(a).reason==='not-easy-only'});
 test('charge supérieure au budget expérimental exclue',()=>{const a=make();a.forecast[1].upper=100;return run(a).reason==='conditional-budget-too-high'});
 test('fatigue actuelle exclut alternative',()=>{const a=make();a.input.journal=journal([[0,{fatigue:'high'}]]);return run(a).alternative===null});
 test('jour indisponible exclu',()=>{const a=make();a.input.availability=setAvailability(a.input.availability,{asOf:'2026-12-16',expectedRevision:a.input.availability.revision,explicit:true,selected:['2026-12-16','2026-12-18']},a.input.now);return run(a).reason==='calendar-protection'});
 test('rendez-vous prioritaire préservé',()=>{const a=make();a.input.ledger=emptyLedger({historyVerified:true,lastAssessment:{date:'2026-07-01',kind:'reference-no-power'}});return run(a).alternative===null});
 test('historique incomplet bloque alternative',()=>{const a=make();a.input.state.trend=fixture(i=>i>=39?0:i%2===0?20:0,[0]);return run(a).alternative===null});
 test('données sources et calendrier de référence intacts',()=>{const a=make(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&r.base.summary.plannedSlots===2&&!JSON.stringify(publicSummary(r)).includes('2026')});
 test('dates non consécutives refusées',()=>{const a=make();a.forecast.splice(1,1);return reject(()=>run(a))});
 test('mode réel interdit',()=>reject(()=>run({...make(),mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
