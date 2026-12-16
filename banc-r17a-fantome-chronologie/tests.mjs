import {prepareGhost,ghostAt,publicSummary,distance} from './timeline.mjs';
import {roadFixture} from '../banc-r14j-preuves-environnements/road-fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
const base={elapsed:300,grade:0};
async function make(opts={}){const raw=roadFixture({...base,...opts}),expectedHash=await hash(raw);return prepareGhost({raw,expectedHash})}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 await test('chronologie GPS originale complète',async()=>{const r=await make();return r.fullElapsedReplayCandidate&&r.trace.points.length===301&&r.trace.elapsedS===300&&r.trace.timerStrict});
 await test('position départ et arrivée exactes',async()=>{const {trace:t}=await make();return ghostAt(t,0).position.lat===t.points[0].lat&&ghostAt(t,300).position.lat===t.points.at(-1).lat});
 await test('interpolation bornée et signalée',async()=>{const {trace:t}=await make();const a=ghostAt(t,12.5);return a.status==='interpolated'&&a.position.alongM>t.points[12].alongM&&a.position.alongM<t.points[13].alongM});
 await test('longue lacune jamais comblée',async()=>{const r=await make({edit:p=>p.i>=30&&p.i<=40?null:p});return r.trace.gaps.length===1&&!r.fullElapsedReplayCandidate&&ghostAt(r.trace,35).position===null});
 await test('temps écoulé distinct du chronomètre',async()=>{const r=await make({events:false});return r.fullElapsedReplayCandidate&&r.trace.timerS===null&&r.trace.pauseS===null});
 await test('chronomètre strict et pauses conservés',async()=>{const r=await make({timer:280,windows:[[0,100],[120,300]]});return r.trace.timerStrict&&r.trace.pauseS===20&&r.trace.elapsedS===300});
 await test('horodatage dupliqué refusé',async()=>!(await make({edit:p=>p.i===50?{...p,t:p.t-1}:p})).trace);
 await test('départ absent refusé',async()=>!(await make({edit:p=>p.i===0?null:p})).trace);
 await test('arrivée absente refusée',async()=>!(await make({edit:p=>p.i===300?null:p})).trace);
 await test('saut de position refusé',async()=>!(await make({edit:p=>p.i===50?{...p,i:p.i+100}:p})).trace);
 await test('home-trainer exclu',async()=>!(await make({sub:6})).trace);
 await test('empreinte incorrecte refusée',async()=>reject(()=>prepareGhost({raw:roadFixture(base),expectedHash:'f'.repeat(64)})));
 await test('interruption refusée',async()=>reject(()=>prepareGhost({raw:roadFixture(base),expectedHash:'f'.repeat(64),active:()=>false})));
 await test('avant et après le parcours, aucune position inventée',async()=>{const {trace:t}=await make();return ghostAt(t,-1).status==='not-started'&&ghostAt(t,301).status==='finished'});
 await test('diagnostic sans coordonnées ni identifiant',async()=>{const r=await make(),s=JSON.stringify(publicSummary(r));return !s.includes(r.trace.activityId)&&!s.includes('lat')&&!s.includes('elapsedS')&&!r.activePrescription&&!r.routeFeasibilityVerified});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
