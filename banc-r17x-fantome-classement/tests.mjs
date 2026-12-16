import {rankObservedReferences,publicSummary} from './ranking.mjs';
import {roadFixture} from '../banc-r17m-fantome-gps-lacunes/fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
const now=631065600000+1165399200*1000+10*86400000;
const context={source:'simulation-fixture',recoveryReviewed:true,recoverySuitable:true,reviewedAt:now};
const limits={durationMinutes:[4,8],distanceKm:[1,3],ascentM:[0,200],ageDays:[1,60]};
const item=async(o={})=>{const raw=roadFixture({elapsed:300,grade:0,...o});return {id:await hash(raw),raw}};
const qualified=x=>({...x,conditions:{source:'simulation-fixture',activityId:x.id,reviewedAt:now,routeQualified:true,weatherComparable:true,observedBoundariesReviewed:true}});
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const a=await item(),b=await item({start:1165399200+86400,edit:p=>p.i===150?null:p}),c=await item({start:1165399200-86400}),d=await item({elapsed:500});
 const run=(originals=[a,b],o={})=>rankObservedReferences({mode:'simulation',originals,limits,now,context,...o});
 await test('priorité au GPS continu à conditions équivalentes',async()=>{const r=await run([b,a]);return r.candidates[0].id===a.id&&r.status==='conditions-pending'});
 await test('conditions qualifiées avant préférence technique',async()=>{const r=await run([a,qualified(b)]);return r.reviewCandidateId===b.id&&r.status==='fixture-review-candidate'});
 await test('météo inconnue ne donne aucune autorisation',async()=>{const r=await run([a]);return r.reviewCandidateId===null&&!r.activePrescription});
 await test('conditions liées à la bonne référence',async()=>{const r=await run([{...a,conditions:qualified(b).conditions}]);return r.status==='conditions-pending'});
 await test('conditions périmées refusées',async()=>{const q=qualified(a);q.conditions.reviewedAt=now-1;return (await run([q])).status==='conditions-pending'});
 await test('repos non évalué bloque classement',async()=>{const r=await run([a],{context:{...context,recoveryReviewed:false}});return r.status==='deferred'&&r.candidates.length===0});
 await test('fatigue incompatible bloque classement',async()=>{const r=await run([a],{context:{...context,recoverySuitable:false}});return r.reason==='recovery-not-qualified'});
 await test('enveloppe de durée respectée',async()=>{const r=await run([d]);return r.status==='no-candidate'&&r.rejected['outside-envelope']===1});
 await test('historique utilisé exclu',async()=>{const r=await run([a,b],{used:[a.id]});return r.candidates.length===1&&r.rejected['already-used']===1});
 await test('ancienneté départage à difficulté égale',async()=>{const r=await run([c,a]);return r.candidates[0].id===a.id});
 await test('empreinte incorrecte bloque tout',()=>reject(()=>run([{...a,id:b.id}])));
 await test('doublon refusé',()=>reject(()=>run([a,a])));
 await test('mode réel refusé',()=>reject(()=>run([a],{mode:'live'})));
 await test('export agrégé sans identifiant',async()=>{const p=publicSummary(await run([qualified(a),b]));return p.count===2&&p.conditionsQualified===1&&!JSON.stringify(p).includes(a.id)&&!p.activePrescription&&!p.referenceApproved});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
