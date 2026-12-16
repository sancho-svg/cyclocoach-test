import {prepareGhost,distance} from '../banc-r17a-fantome-chronologie/timeline.mjs';
import {roadFixture} from '../banc-r14j-preuves-environnements/road-fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {createConservativeMatcher,timeRange} from './match.mjs';
function synthetic(coords){let along=0;const points=coords.map(([x,y],i)=>{const a={lat:49+y/111194.9266,lon:.2+x/(111194.9266*Math.cos(49*Math.PI/180)),elapsedS:i};if(i)along+=distance({lat:49+coords[i-1][1]/111194.9266,lon:.2+coords[i-1][0]/(111194.9266*Math.cos(49*Math.PI/180))},a);return {...a,alongM:along}});return {schema:'R17A-ordered-trace-v1',points,gaps:[],lengthM:along,elapsedS:points.length-1}}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const raw=roadFixture({elapsed:300,grade:0}),{trace:t}=await prepareGhost({raw,expectedHash:await hash(raw)});
 const sample=(trace,i,elapsedS=i,extra={})=>({...trace.points[i],elapsedS,accuracy:2,...extra});
 const make=(trace=t)=>{const r=createConservativeMatcher({mode:'simulation',trace});r.start(sample(trace,0),{explicit:true});return r};
 await test('avance robuste avec intervalle',()=>{const r=make().observe(sample(t,8,4));return r.status==='matched-fixture'&&r.deltaRangeS[0]>0});
 await test('retard robuste',()=>{const r=make().observe(sample(t,2,5));return r.status==='matched-fixture'&&r.deltaRangeS[1]<0});
 await test('égalité incertaine sans avance annoncée',()=>{const r=make().observe(sample(t,4));return r.status==='difference-uncertain'&&r.deltaS===null});
 await test('recherche bornée en progression',()=>make().observe(sample(t,4)).segmentsInspected<30);
 await test('route parallèle hors corridor prudent',()=>make().observe(sample(t,4,4,{lon:t.points[4].lon+.00025})).deltaS===null);
 await test('précision insuffisante',()=>make().observe(sample(t,4,4,{accuracy:12})).status==='gps-unqualified');
 await test('lacune de mesure',()=>make().observe(sample(t,6,6)).status==='clock-unqualified');
 await test('saut de position',()=>make().observe(sample(t,100,2)).status==='movement-jump');
 await test('croisement répété : aucune avance inventée',()=>{const p=synthetic([[0,0],[0,10],[0,20],[10,20],[10,10],[0,10],[0,0],[0,-10]]),r=make(p).observe(sample(p,1,3));return r.status==='ambiguous-segments'&&r.deltaS===null});
 await test('pause historique élargit intervalle',()=>{const p=synthetic([[0,0],[0,10],...Array.from({length:12},()=>[0,10]),[0,20]]),s=p.points[1].alongM;const v=timeRange(p,s,s);return v.latest-v.earliest===12});
 await test('trace incohérente refusée',()=>{const p=structuredClone(t);p.points[1].alongM+=1;return reject(()=>createConservativeMatcher({mode:'simulation',trace:p}))});
 await test('interruption définitive du comparatif',()=>{const r=make();r.interrupt();return r.observe(sample(t,1)).status==='comparison-suspended'});
 await test('mode réel refusé',()=>reject(()=>createConservativeMatcher({mode:'live',trace:t})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
