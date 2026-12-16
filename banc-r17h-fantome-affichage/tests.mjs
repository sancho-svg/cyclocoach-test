import {createGhostView,publicSummary} from './view.mjs';
import {prepareGhost} from '../banc-r17a-fantome-chronologie/timeline.mjs';
import {roadFixture} from '../banc-r14j-preuves-environnements/road-fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const raw=roadFixture({elapsed:300,grade:0}),{trace}=await prepareGhost({raw,expectedHash:await hash(raw)});
 const sample=(i,elapsedS=i,extra={})=>({...trace.points[i],elapsedS,accuracy:2,...extra});
 const make=()=>{const v=createGhostView({mode:'simulation',trace,cadence:[89,91]});v.start(sample(0));return v};
 await test('deux positions distinctes avec avance qualifiée',()=>{const r=make().observe(sample(8,4));return r.delta.direction==='ahead'&&r.delta.seconds>=1&&r.cyclist.y!==r.ghost.y});
 await test('retard affiché sans incitation',()=>{const r=make().observe(sample(2,5));return r.delta.direction==='behind'&&!r.voiceAuthorized});
 await test('écart incertain masqué',()=>make().observe(sample(4)).delta===null);
 await test('GPS imprécis : positions et écart masqués',()=>{const r=make().observe(sample(4,4,{accuracy:40}));return !r.cyclist&&!r.ghost&&!r.delta});
 await test('cadence toujours lisible après suspension',()=>{const r=make().interrupt();return r.cadenceLabel==='89–91 tr/min'&&r.comparisonLabel==='Comparaison suspendue'});
 await test('tracé conservé en ordre et dans cadre',()=>{const r=make().observe(sample(4));return r.route.length===trace.points.length&&r.route.every(p=>p.x>=19&&p.x<=321&&p.y>=19&&p.y<=241)});
 await test('tracé non modifié',()=>{const s=JSON.stringify(trace);make().observe(sample(4));return s===JSON.stringify(trace)});
 await test('diagnostic sans coordonnées ni valeur sportive',()=>{const p=publicSummary(make().observe(sample(8,4)));return !['route','cyclist','ghost','delta','cadenceLabel'].some(k=>Object.hasOwn(p,k))&&!p.privateValuesExported&&!p.activePrescription});
 await test('mode réel interdit',()=>reject(()=>createGhostView({mode:'live',trace,cadence:[89,91]})));
 await test('cadence invalide refusée',()=>reject(()=>createGhostView({mode:'simulation',trace,cadence:[100,80]})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
