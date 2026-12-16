import {inspectSparseGhost} from './probe.mjs';
import {roadFixture} from './fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
async function make(o={}){const raw=roadFixture({elapsed:300.537,events:false,grade:0,...o});return inspectSparseGhost({raw,expectedHash:await hash(raw)})}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 await test('chronologie complète et fraction conservées',async()=>{const r=await make();return r.observedReplayCandidate&&r.trace.declaredElapsedMs===300537&&r.pauseEvidence.tier===2});
 await test('premier point sans coordonnées toléré sans invention',async()=>{const r=await make({edit:p=>p.i===0?{...p,missingGps:true}:p});return r.observedReplayCandidate&&r.diagnostics.leadingMissing===1&&r.trace.startOffsetMs===1000&&r.trace.points.length===300&&r.pauseEvidence.tier===2});
 await test('début absent de plusieurs secondes refusé',async()=>{const r=await make({edit:p=>p.i<3?{...p,missingGps:true}:p});return !r.observedReplayCandidate&&r.reason==='gps-endpoint-unqualified'});
 await test('coordonnée manquante intérieure distinguée',async()=>{const r=await make({edit:p=>p.i===150?{...p,missingGps:true}:p});return r.observedReplayCandidate&&r.diagnostics.interiorMissing===1&&r.trace.gaps.length===1&&r.trace.gaps[0].missingRecords===1&&r.pauseEvidence.tier===null});
 await test('lacune GPS longue toujours exclue',async()=>{const r=await make({edit:p=>p.i>=150&&p.i<=160?{...p,missingGps:true}:p});return !r.observedReplayCandidate&&r.reason==='long-gps-gap'&&r.diagnostics.longGpsGap===1});
 await test('long intervalle sans enregistrement toujours exclu',async()=>{const r=await make({edit:p=>p.i>=150&&p.i<=160?null:p});return r.reason==='long-gps-gap'&&r.diagnostics.missingCoordinate===0});
 await test('horodatage dupliqué distingué du GPS',async()=>{const r=await make({edit:p=>p.i===150?{...p,t:p.t-1}:p});return r.reason==='record-time-unqualified'&&r.diagnostics.nonIncreasingTime===1});
 await test('horodatage absent distingué',async()=>{const r=await make({edit:p=>p.i===150?{...p,t:0xffffffff}:p});return r.reason==='record-time-unqualified'&&r.diagnostics.missingTime===1});
 await test('pause déclarée non quantifiée strictement reste exclue',async()=>{const r=await make({timer:280.537,edit:p=>p.i===0?{...p,missingGps:true}:p});return r.observedReplayCandidate&&r.pauseEvidence.tier===null});
 await test('aucune coordonnée inventée ni autorisation',async()=>{const r=await make({edit:p=>p.i===150?{...p,missingGps:true}:p});return r.trace.points.length===300&&!r.fullSessionReplayProven&&!r.activePrescription});
 await test('absence complète de GPS détectée',async()=>{const r=await make({edit:p=>({...p,missingGps:true})});return r.reason==='insufficient-gps'&&r.diagnostics.missingCoordinate===301});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
