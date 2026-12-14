import {reviewTerrain} from './review.mjs';
import {makeFit,makeG2} from './binary-fixture.mjs';
import {inspectDuraFit} from './fit-observations.mjs';
import {runTests as auditTests} from './tests.mjs';
import {runTests as fitTests} from './fit-tests.mjs';
export async function runBinaryTests(){
 const checks=[...auditTests().checks,...fitTests().checks];
 const check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 const rejects=async f=>{try{await f();return false}catch{return true}};
 const json=()=>JSON.stringify(makeG2());
 await check('Véritable décodage FIT binaire, CRC vérifié',async()=>{let x=await inspectDuraFit(makeFit());return x.preview.crcVerified&&x.preview.kind==='road'&&x.preview.recordCount===5&&x.preview.distanceMeters===20&&/^[a-f0-9]{64}$/.test(x.preview.sha256)});
 await check('FIT binaire en-tête 14 octets',async()=>{let x=await inspectDuraFit(makeFit({header14:true}));return x.preview.crcVerified&&x.observation.recordCount===5});
 await check('Cadence binaire zéro et absente distinctes',async()=>{let x=(await inspectDuraFit(makeFit())).observation;return x.cadence.zeroCadence===1&&x.cadence.absent===1&&x.cadence.positiveCadence===3});
 await check('FC binaire absente et moyenne disponible',async()=>{let x=(await inspectDuraFit(makeFit())).observation;return x.heart.absent===1&&x.heart.valid===4&&x.heart.mean===132});
 await check('CRC altéré rejeté',()=>rejects(()=>inspectDuraFit(makeFit({brokenCrc:true}))));
 await check('Sport non cycliste rejeté',()=>rejects(()=>inspectDuraFit(makeFit({sport:1}))));
 await check('Chronologie binaire inversée rejetée',()=>rejects(()=>inspectDuraFit(makeFit({backwards:true}))));
 await check('Horodatage binaire dupliqué préservé',async()=>{let x=await inspectDuraFit(makeFit({duplicate:true}));return x.preview.duplicates===1&&x.observation.duplicates===1});
 await check('Horodatage binaire absent préservé',async()=>{let x=await inspectDuraFit(makeFit({missingTime:true}));return x.preview.missingTime===1&&x.observation.missingTime===1});
 await check('Chaîne JSON et FIT binaire, départ Dura différé',async()=>{let x=await reviewTerrain(json(),makeFit());return x.fit.metadata.reportedStartDifferenceMs===2000&&x.fit.metadata.reportedOverlapMs===5000&&x.g2.both.qualifiedMoving===8&&!x.associationAuthorized});
 await check('FIT corrompu : diagnostic téléphone conservé',async()=>{let x=await reviewTerrain(json(),makeFit({brokenCrc:true}));return x.fit===null&&x.fitError.includes('CRC')&&x.g2.coverage.observedBuckets===10});
 await check('FIT absent : bilan partiel explicite',async()=>{let x=await reviewTerrain(json());return x.status==='a-examiner'&&x.reservations.includes('FIT indépendant absent')});
 await check('Guide incomplet signalé même si capteurs valides',async()=>{let x=await reviewTerrain(json(),makeFit());return x.reservations.includes('Séquence guidée incomplète')});
 await check('Interruption : aucune conclusion retournée',()=>rejects(()=>reviewTerrain(json(),makeFit(),{active:()=>false})));
 await check('JSON malformé rejeté',()=>rejects(()=>reviewTerrain('{',makeFit())));
 await check('Pas de preuve ANT+ ni synchronisation ni apprentissage',async()=>{let x=await reviewTerrain(json(),makeFit());return !x.duraProtocolVerified&&!x.physicalSynchronizationProven&&!x.phaseAttributionAuthorized&&!x.learningEligible&&!x.persisted});
 return {checks,passed:checks.filter(x=>x.ok).length,total:checks.length};
}
