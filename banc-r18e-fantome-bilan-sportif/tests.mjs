import {compareSport,publicSummary} from './bilan.mjs';
const referenceId='a'.repeat(64),liveId='b'.repeat(64);
const route={source:'simulation-fixture',referenceId,liveId,lengthM:1000};
const context={sameOrderedRouteReviewed:true,weatherComparable:true,effortComparable:true,stopsReviewed:true,commonCadenceTargetReviewed:true};
const side=(o={})=>({source:'simulation-fixture',movingS:100,heartSeconds:100,heartMean:140,pedalingSeconds:100,cadenceSeconds:100,cadenceMean:90,inTargetSeconds:80,...o});
const s=(fromM,toM,o={})=>({fromM,toM,riseM:(toM-fromM)*.05,qualified:true,sameOrderedSegmentReviewed:true,historical:side(),live:side({movingS:100,heartMean:135,cadenceMean:91,inTargetSeconds:90}),...o});
const segments=[s(0,500),s(500,1000)];
const run=(o={})=>compareSport({mode:'simulation',referenceId,liveId,route,segments,context,verdict:{status:'fixture-ghost-beaten'},...o});
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 test('vitesse identique FC inférieure visible sans victoire automatique',()=>{const r=run();return r.deltas.speedKmh===0&&r.deltas.heartBpm===-5&&!r.physiologicalProgressProven});
 test('cadence et respect de cible distincts',()=>{const r=run();return r.deltas.cadenceRpm===1&&r.deltas.targetPercent===10});
 test('VAM et efficience sur les mêmes segments montants',()=>{const r=run();return r.historical.vam===900&&r.live.vam===900&&r.deltas.vamPerHeart>0});
 test('absence de fréquence cardiaque : pas de zéro inventé',()=>{const r=run({segments:[s(0,1000,{live:side({heartSeconds:0,heartMean:null})})]});return r.deltas.heartBpm===null&&r.deltas.vamPerHeart===null});
 test('couverture cadence insuffisante',()=>{const r=run({segments:[s(0,1000,{live:side({cadenceSeconds:20,inTargetSeconds:10})})]});return r.deltas.cadenceRpm===null&&r.deltas.targetPercent===null});
 test('cibles historiques différentes ou inconnues',()=>run({context:{...context,commonCadenceTargetReviewed:false}}).deltas.targetPercent===null);
 test('parcours insuffisamment apparié',()=>run({segments:[s(0,500)]}).reason==='paired-coverage-insufficient');
 test('terrain plat : pas de VAM significative',()=>run({segments:[s(0,1000,{riseM:0})]}).deltas.vam===null);
 test('météo ou effort non comparable',()=>[ {weatherComparable:false},{effortComparable:false},{stopsReviewed:false}].every(o=>run({context:{...context,...o}}).deltas===null));
 test('identité de référence incohérente',()=>run({route:{...route,referenceId:'c'.repeat(64)}}).deltas===null);
 test('segments superposés refusés',()=>reject(()=>run({segments:[s(0,600),s(500,1000)]})));
 test('résultat non comparable interdit les conclusions',()=>run({verdict:{status:'not-comparable'}}).deltas===null);
 test('aucune FTP ni progression physiologique déduite',()=>!run().ftpEstimated&&!run().physiologicalProgressProven);
 test('export minimal et mode réel refusé',()=>reject(()=>run({mode:'live'}))&&!Object.hasOwn(publicSummary(run()),'deltas'));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
