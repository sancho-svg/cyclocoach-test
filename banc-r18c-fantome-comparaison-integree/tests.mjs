import {createComparison,publicSummary} from './comparison.mjs';
import {distance} from '../banc-r17a-fantome-chronologie/timeline.mjs';
const p=[];let along=0;for(let i=0;i<=100;i++){const a={lat:49+i*6/111194.9266,lon:.2,elapsedS:i};if(i)along+=distance(p.at(-1),a);p.push({...a,alongM:along})}
const trace={schema:'R17A-ordered-trace-v1',points:p,gaps:[],elapsedS:100,lengthM:along};
const fix=(i,t=i)=>({lat:p[i].lat,lon:p[i].lon,accuracy:.2,elapsedS:t});
const sample=(t,moving=true,extra={})=>({source:'simulation-fixture',t:t*1000,gpsQualified:true,routeCertain:true,speedKmh:moving?21.6:0,stationaryVerified:!moving,movementVerified:moving,...extra});
const ctx={safeContext:true,routeCertain:true,moving:true};
const make=(o={})=>createComparison({mode:'simulation',trace,historicalCoverageReviewed:true,cadence:[89,91],...o});
const start=c=>c.start(fix(0),sample(0),{explicit:true});
const stopped=()=>{const c=make();start(c);c.observe(fix(1),sample(1),ctx);for(let t=2;t<=6;t++)c.observe(fix(1,t),sample(t,false),{...ctx,moving:false});c.observe(fix(2,7),sample(7),ctx);return c};
const review=c=>c.reviewEpisode(0,{source:'simulation-fixture',independentlyReviewed:true,startMs:1000,endMs:7000,cause:'traffic'});
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 test('cadence permanente et horloges explicitement distinctes',()=>{const c=make(),r=start(c);return r.cadenceLabel==='89–91 tr/min'&&r.ghostClock==='historical-elapsed'&&r.comparisonClock==='traffic-adjusted-at-matched-position'});
 test('position historique affichée sans décaler son horloge',()=>{const c=make();start(c);const r=c.observe(fix(2,1),sample(1),ctx);return r.ghostPosition?.lat===p[1].lat&&r.state==='tracking'});
 test('arrêt en cours sans écart corrigé',()=>{const c=make();start(c);c.observe(fix(1),sample(1),ctx);const r=c.observe(fix(1,2),sample(2,false),{...ctx,moving:false});return r.state==='tracking'&&!r.delta&&r.adjustedDeltaMs===null});
 test('arrêt fermé mais non revu : comparaison masquée',()=>stopped().status().adjustedDeltaMs===null);
 test('cause routière revue : reprise du calcul borné',()=>{const c=stopped();review(c);const r=c.observe(fix(3,8),sample(8),ctx);return r.state==='tracking'&&Array.isArray(r.adjustedDeltaMs)&&r.adjustedDeltaMs[0]<=0&&r.adjustedDeltaMs[1]>=0});
 test('aucun décompte de pause imposée au feu',()=>{const c=stopped();review(c);return !Object.hasOwn(c.status(),'pausePlan')&&!c.status().realAudioEnabled});
 test('preuve historique absente : écart corrigé masqué',()=>{const c=make({historicalCoverageReviewed:false});start(c);return c.observe(fix(2,1),sample(1),ctx).adjustedDeltaMs===null});
 test('contexte non sûr masque écart sans inventer de correction',()=>{const c=make();start(c);return c.observe(fix(1),sample(1),{...ctx,safeContext:false}).adjustedDeltaMs===null});
 test('horloges des deux moteurs incohérentes : suspension',()=>{const c=make();start(c);return c.observe(fix(1),sample(2),ctx).reason==='clock-divergent'});
 test('GPS douteux suspend les deux moteurs',()=>{const c=make();start(c);return c.observe({...fix(1),accuracy:30},sample(1),ctx).state==='suspended'});
 test('interruption explicite masque position et écart',()=>{const c=make();start(c);const r=c.interrupt();return r.state==='suspended'&&!r.ghostPosition&&!r.delta});
 test('mode réel refusé et export sans coordonnées ni durées',()=>reject(()=>make({mode:'live'}))&&!Object.hasOwn(publicSummary(start(make())),'ghostPosition')&&!Object.hasOwn(publicSummary(start(make())),'rawDeltaMs'));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
