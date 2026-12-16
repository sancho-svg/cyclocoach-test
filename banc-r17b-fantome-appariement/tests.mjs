import {prepareGhost} from '../banc-r17a-fantome-chronologie/timeline.mjs';
import {roadFixture} from '../banc-r14j-preuves-environnements/road-fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {createMatcher,timeAtProgress} from './match.mjs';
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const raw=roadFixture({elapsed:300,grade:0}),{trace:t}=await prepareGhost({raw,expectedHash:await hash(raw)});
 const sample=(i,elapsedS=i,extra={})=>({...t.points[i],elapsedS,accuracy:3,...extra});
 const make=()=>{const r=createMatcher({mode:'simulation',trace:t});r.start(sample(0),{explicit:true});return r};
 await test('avance au même point de progression',()=>{const r=make().observe(sample(8,5));return r.status==='matched-fixture'&&Math.abs(r.deltaS-3)<.1});
 await test('retard au même point de progression',()=>{const r=make().observe(sample(5,8));return r.status==='matched-fixture'&&Math.abs(r.deltaS+3)<.1});
 await test('égalité',()=>Math.abs(make().observe(sample(5)).deltaS)<.1);
 await test('départ distant non qualifié',()=>createMatcher({mode:'simulation',trace:t}).start(sample(0,0,{lat:48}),{explicit:true}).status==='start-unqualified');
 await test('départ volontaire requis',()=>createMatcher({mode:'simulation',trace:t}).start(sample(0)).status==='start-unqualified');
 await test('perte de précision masque écart',()=>make().observe(sample(5,5,{accuracy:40})).deltaS===null);
 await test('horloge avec lacune suspendue',()=>make().observe(sample(20,20)).status==='clock-unqualified');
 await test('saut de progression refusé',()=>make().observe(sample(100,5)).status==='off-route-or-order-unqualified');
 await test('sortie du tracé suspend la comparaison',()=>{const r=make();return r.observe(sample(5,5,{lon:.3})).deltaS===null&&r.observe(sample(6)).status==='comparison-suspended'});
 await test('recul notable non accepté',()=>{const r=make();r.observe(sample(10,5));return r.observe(sample(1,6)).deltaS===null});
 await test('pause historique rend le temps au même point ambigu',()=>{const p={lengthM:20,points:[{alongM:0,elapsedS:0},{alongM:10,elapsedS:5},{alongM:10,elapsedS:20},{alongM:20,elapsedS:25}]};const a=timeAtProgress(p,10);return a.earliest===5&&a.latest===20&&a.ambiguous});
 await test('aucune autorisation sportive',()=>{const r=make().observe(sample(5));return r.simulation&&!r.activePrescription&&!r.routeEquivalenceProven});
 await test('mode réel refusé',()=>reject(()=>createMatcher({mode:'live',trace:t})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
