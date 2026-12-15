import {reviewG3,inspectCadence} from './review.mjs';
import {makeG2,makeFit} from '../audit-terrain-g2/binary-fixture.mjs';
import {runStatusTests,cadenceReport} from '../terrain-guide-g3/status.mjs';
function fixture(){
 const d=makeG2();d.version='Terrain-guide-G3';d.cache={ok:true,passed:8,total:8};d.statusTests=runStatusTests();
 for(const r of d.rows)r.cadenceState=r.cadenceValid?'measured':r.cadenceLinked?'waiting':'gatt-unlinked';
 d.rows[0].cadenceState='no-recent-crank';d.rows[1].cadenceState='packet-stale';
 d.ble.cadenceStatus=cadenceReport(d.rows);return d;
}
export async function runG3ReviewTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 await check('G3 : cache et témoins exacts, état par créneau',()=>{let r=inspectCadence(fixture());return r.allObserved.counts.measured===8&&r.allObserved.counts['no-recent-crank']===1&&r.allObserved.counts['packet-stale']===1});
 await check('G3 : dénominateur de mouvement qualifié',()=>{let r=inspectCadence(fixture());return r.observedMoving===9&&r.qualifiedMoving.measured===8&&r.qualifiedMoving['packet-stale']===1&&r.measuredPctMoving===88.89});
 await check('G3 : faux statut mesuré refusé',()=>reject(()=>{let d=fixture();d.rows[1].cadenceState='measured';return inspectCadence(d)}));
 await check('G3 : liaison contradictoire refusée',()=>reject(()=>{let d=fixture();d.rows[1].cadenceState='gatt-unlinked';return inspectCadence(d)}));
 await check('G3 : résumé falsifié refusé',()=>reject(()=>{let d=fixture();d.ble.cadenceStatus.counts.measured++;return inspectCadence(d)}));
 await check('G3 : témoin falsifié refusé',()=>reject(()=>{let d=fixture();d.statusTests.checks[0].ok=false;return inspectCadence(d)}));
 await check('G3 : ancien diagnostic non promu',()=>reject(()=>inspectCadence(makeG2())));
 await check('G3 : cache incomplet refusé',()=>reject(()=>{let d=fixture();d.cache.passed=7;return inspectCadence(d)}));
 await check('G3 : FIT binaire vérifié et rapport commun',async()=>{let r=await reviewG3(JSON.stringify(fixture()),makeFit());return r.schema==='G3-combined-review-v1'&&r.sourceCache.passed===8&&r.fit.metadata.reportedOverlapMs===5000&&r.common.both.qualifiedMoving===8&&!r.associationAuthorized});
 await check('G3 : FIT altéré ne détruit pas le diagnostic',async()=>{let r=await reviewG3(JSON.stringify(fixture()),makeFit({brokenCrc:true}));return r.fit===null&&r.fitError.includes('CRC')&&r.cadence.allObserved.rows===10});
 await check('G3 : FIT absent signalé, aucune synchronisation',async()=>{let r=await reviewG3(JSON.stringify(fixture()));return r.reservations.includes('FIT indépendant absent')&&!r.duraProtocolVerified&&!r.physicalSynchronizationProven});
 await check('G3 : aucune roue libre ni faute matérielle déduite',()=>{let r=inspectCadence(fixture());return !r.coastingProven&&!r.physicalSensorFaultInferred});
 await check('G3 : lecture interrompue refusée',()=>reject(()=>reviewG3(JSON.stringify(fixture()),makeFit(),{active:()=>false})));
 await check('G3 : donnée originale intacte',()=>{let d=fixture(),s=JSON.stringify(d);inspectCadence(d);return s===JSON.stringify(d)});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
