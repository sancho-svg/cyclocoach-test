import {compareAtProgress,publicSummary} from './clock.mjs';
const side=(elapsedMs,stops=[],extra={})=>({source:'simulation-fixture',elapsedMs:Array.isArray(elapsedMs)?elapsedMs:[elapsedMs,elapsedMs],stops,coverageReviewed:true,...extra});
const stop=(startMs,endMs,extra={})=>({source:'simulation-fixture',startMs,endMs,durationMs:[endMs-startMs,endMs-startMs],cause:'traffic',causeVerified:true,stationaryVerified:true,closed:true,...extra});
const context={sameOrderedPositionReviewed:true,routeCertain:true,safeContext:true,moving:true};
const run=(historical=side(120000),live=side(120000),extra={})=>compareAtProgress({mode:'simulation',scope:'observed-section-only',historical,live,context,...extra});
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 test('feu rouge historique, vert au nouveau passage : pas de fausse avance',()=>{const r=run(side(165000,[stop(60000,105000)]),side(120000));return r.rawDeltaMs[0]===45000&&r.adjustedDeltaMs[0]===0&&r.direction===null});
 test('feu rouge actuel : pas de faux retard',()=>{const r=run(side(120000),side(165000,[stop(60000,105000)]));return r.rawDeltaMs[0]===-45000&&r.adjustedDeltaMs[0]===0});
 test('arrêt routier supérieur à une minute reste routier',()=>{const r=run(side(200000,[stop(30000,110000)]),side(120000));return r.adjustedDeltaMs[0]===0&&r.trafficDeduction.historical[0]===80000});
 test('pause volontaire conservée dans le temps',()=>run(side(200000,[stop(30000,110000,{cause:'voluntary-rest'})]),side(120000)).adjustedDeltaMs[0]===80000);
 test('cause inconnue : comparaison suspendue sans correction',()=>{const r=run(side(200000,[stop(30000,110000,{cause:'unknown',causeVerified:false})]));return r.status==='comparison-suspended'&&r.adjustedDeltaMs===null});
 test('cause routière non prouvée : aucune déduction',()=>run(side(200000,[stop(30000,110000,{causeVerified:false})])).adjustedDeltaMs===null);
 test('immobilité non prouvée : aucune déduction',()=>run(side(200000,[stop(30000,110000,{stationaryVerified:false})])).adjustedDeltaMs===null);
 test('arrêt en cours : aucun écart affiché',()=>run(side(120000),side(100000,[stop(60000,110000,{closed:false})])).reason==='stop-in-progress');
 test('durée incertaine : conserver les bornes',()=>{const r=run(side([164000,166000],[stop(60000,106000,{durationMs:[44000,46000]})]),side(120000));return r.adjustedDeltaMs[0]===-2000&&r.adjustedDeltaMs[1]===2000&&r.direction===null});
 test('avance conservatrice après correction',()=>{const r=run(side(170000,[stop(60000,105000)]),side(120000));return r.direction==='ahead'&&r.minimumDifferenceMs===5000});
 test('contexte non sûr ou position différente bloque écart',()=>[ {safeContext:false},{sameOrderedPositionReviewed:false},{moving:false}].every(o=>run(side(120000),side(100000),{context:{...context,...o}}).adjustedDeltaMs===null));
 test('couverture inconnue bloque comparaison',()=>run(side(120000,[],{coverageReviewed:false})).status==='comparison-suspended');
 test('intervalles superposés refusés',()=>reject(()=>run(side(120000,[stop(1000,3000),stop(2000,4000)]))));
 test('mode réel refusé et export minimal',()=>reject(()=>run(side(120000),side(120000),{mode:'live'}))&&!Object.hasOwn(publicSummary(run()),'rawDeltaMs')&&!publicSummary(run()).realComparisonAuthorized);
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
