import {prepareObservedGhost,assessObservedPauses} from './timeline.mjs';
import {roadFixture} from '../banc-r14j-preuves-environnements/road-fixture.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
const make=async(o={})=>{const raw=roadFixture({elapsed:300,grade:0,...o}),r=await prepareObservedGhost({raw,expectedHash:await hash(raw)});return {raw,r,p:r.observedReplayCandidate?assessObservedPauses(readFIT(raw),r.trace):null}};
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 await test('seconde entière conservée',async()=>{const {r,p}=await make();return r.observedReplayCandidate&&r.trace.boundaryExact&&p.tier===1});
 await test('millisecondes conservées sans prolonger le GPS',async()=>{const {r,p}=await make({elapsed:300.537,events:false});return r.observedReplayCandidate&&r.trace.declaredElapsedMs===300537&&r.trace.elapsedS===300&&r.trace.endOffsetMs===-537&&!r.trace.boundaryExact&&p.tier===2&&!r.fullSessionReplayProven});
 await test('événement final arrondi ne devient pas horloge stricte',async()=>{const {r,p}=await make({elapsed:300.537,windows:[[0,301]]});return r.observedReplayCandidate&&!r.trace.timerStrict&&p.tier===2});
 await test('premier point décalé conservé',async()=>{const {r,p}=await make({elapsed:300.537,events:false,edit:x=>x.i===0?null:x});return r.observedReplayCandidate&&r.trace.startOffsetMs===1000&&r.trace.elapsedS===299&&p.tier===2});
 await test('lacune de début excessive refusée',async()=>!(await make({edit:x=>x.i<2?null:x})).r.trace);
 await test('lacune de fin excessive refusée',async()=>!(await make({edit:x=>x.i>=299?null:x})).r.trace);
 await test('lacune GPS interne toujours refusée au rejeu',async()=>!(await make({edit:x=>x.i>=100&&x.i<=110?null:x})).r.observedReplayCandidate);
 await test('pause déclarée sans événement vérifiable exclue',async()=>{const {p}=await make({elapsed:300.537,timer:280.537,events:false});return p.tier===null});
 await test('pause importante reste exclue',async()=>{const {p}=await make({timer:270,windows:[[0,100],[130,300]]});return p.tier===null});
 await test('aucun faux résultat final complet',async()=>{const {r}=await make();return !r.fullSessionReplayProven&&!r.activePrescription&&!r.originalModified});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
