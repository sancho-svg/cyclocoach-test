import {createComparison} from './finish.mjs';
import {distance} from '../banc-r17a-fantome-chronologie/timeline.mjs';
const points=[];let along=0;for(let i=0;i<=100;i++){const a={lat:49+i*6/111194.9266,lon:.2,elapsedS:i};if(i)along+=distance(points.at(-1),a);points.push({...a,alongM:along})}
const trace={schema:'R17A-ordered-trace-v1',points,gaps:[],elapsedS:100,lengthM:along};
const fix=(i,t)=>({lat:points[i].lat,lon:points[i].lon,accuracy:.2,elapsedS:t});
const sample=t=>({source:'simulation-fixture',t:t*1000,gpsQualified:true,routeCertain:true,speedKmh:43.2,stationaryVerified:false,movementVerified:true});
const ctx={source:'simulation-fixture',safeContext:true,routeCertain:true,moving:true,finishBoundaryVerified:true,routeCompleteReviewed:true,weatherComparable:true,effortComparable:true,guidanceRespected:true,sameOrderedPositionReviewed:true};
const make=(o={})=>createComparison({mode:'simulation',trace,historicalCoverageReviewed:true,cadence:[89,91],...o});
const run=(extra={},o={},duration=50)=>{const s=make(o);s.start(fix(0,0),sample(0),{explicit:true});for(let t=1;t<duration;t++)s.observe(fix(Math.floor(t*100/duration),t),sample(t),ctx);return {s,r:s.finish(fix(100,duration),sample(duration),{...ctx,...extra})}};
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 test('arrivée valide et avance bornée',()=>{const {r}=run();return r.state==='finished'&&r.verdict.status==='fixture-ghost-beaten'&&r.verdict.adjustedDeltaMs[0]===50000&&r.verdict.adjustedDeltaMs[1]===51000});
 test('annonce finale candidate uniquement en simulation',()=>{const {r}=run();return r.verdict.announcementCandidate==='Ton fantôme est battu.'&&!r.realAudioEnabled&&!r.verdict.physiologicalProgressProven});
 test('météo non comparable',()=>run({weatherComparable:false}).r.verdict.status==='not-comparable');
 test('effort non comparable',()=>run({effortComparable:false}).r.verdict.announcementCandidate===null);
 test('consignes non respectées',()=>run({guidanceRespected:false}).r.verdict.status==='not-comparable');
 test('historique des arrêts inconnu',()=>run({}, {historicalCoverageReviewed:false}).r.verdict.status==='not-comparable');
 test('temps identique ne vaut pas victoire',()=>run({}, {},100).r.verdict.status==='difference-not-established');
 test('temps inférieur insuffisant pour conclure à un progrès physiologique',()=>!run().r.verdict.physiologicalProgressProven);
 test('arrivée anticipée refusée',()=>{const s=make();s.start(fix(0,0),sample(0),{explicit:true});return s.finish(fix(2,1),sample(1),ctx).state==='suspended'});
 test('limite arrivée non vérifiée',()=>run({finishBoundaryVerified:false}).r.state==='suspended');
 test('clôture immuable',()=>{const {s,r}=run();return s.interrupt()===r&&s.finish(fix(100,50),sample(50),ctx)===r});
 test('mode réel refusé',()=>{try{make({mode:'live'});return false}catch{return true}});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
