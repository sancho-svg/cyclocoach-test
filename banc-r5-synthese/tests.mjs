import {synthesize,diagnostic} from './synthesis.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const fit=o=>new Uint8Array(qualifiedFixture(o)),ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)};
const later={start:1165409200};
async function rejects(f){let no=false;try{await f()}catch{no=true}ok(no,'Refus attendu')}
export async function runTests(){const checks=[];const test=async(name,f)=>{try{await f();checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 await test('Bilan unique, cohérence des couvertures',async()=>{const v=await synthesize([fit({})]),r=v.reports[0];ok(r.declared.distanceMeters===600&&r.intervals.observed.seconds===100&&r.slopes.seconds===99&&r.cadences.acceptedSeconds===99&&v.comparison===null)});
 await test('Deux FIT distincts ordonnés et groupes comparables',async()=>{const v=await synthesize([fit({...later,hr:135}),fit({})]);ok(v.reports[0].declared.meanHeart===130&&v.comparison.compatible&&v.comparison.common.length===1&&v.comparison.common[0].after.heart===135&&!v.comparison.progressionProven)});
 await test('FIT identiques et sessions superposées refusés',async()=>{await rejects(()=>synthesize([fit({}),fit({})]));await rejects(()=>synthesize([fit({}),fit({variant:1})]))});
 await test('Modes temporels différents non comparés',async()=>{const v=await synthesize([fit({}),fit({...later,timer:99.5})]);ok(!v.comparison.compatible&&!v.comparison.common.length)});
 await test('Deux modes provisoires restent descriptifs',async()=>{const v=await synthesize([fit({timer:99.5}),fit({...later,timer:99.5})]);ok(v.comparison.compatible&&v.reports.every(r=>!r.intervals.strictTimerVerified)&&!v.learningEligible&&v.optimalCadence===null)});
 await test('Indoor et route non comparés',async()=>{const v=await synthesize([fit({}),fit({...later,sub:6})]);ok(!v.comparison.compatible&&v.reports[1].slopes.seconds===0)});
 await test('Cadences différentes sans groupe commun',async()=>{const v=await synthesize([fit({cad:85}),fit({...later,cad:95})]);ok(v.comparison.compatible&&!v.comparison.common.length)});
 await test('Échantillon limité signalé sans classement',async()=>{const v=await synthesize([fit({elapsed:20}),fit({...later,elapsed:20})]);ok(!v.comparison.common[0].sampleSufficient&&!v.comparison.routeEquivalenceProven&&v.officialScore===null)});
 await test('Diagnostic sans valeur sportive ou empreinte',async()=>{const d=diagnostic(await synthesize([fit({})]));ok(Object.keys(d).sort().join(',')==='allCrcVerified,allRoadEligible,associationAuthorized,comparisonAvailable,files,learningEligible,modes,observationsAvailable,ok,persisted,phaseAttributionAuthorized,progressionProven,routeEquivalenceProven'&&!d.persisted&&!d.learningEligible)});
 await test('CRC, interruption, limites et octets intacts',async()=>{const b=fit({}),c=b.slice();await synthesize([b]);ok(b.every((x,i)=>x===c[i]));await rejects(()=>synthesize([b],{active:()=>false}));await rejects(()=>synthesize([]));await rejects(()=>synthesize([b,b,b]));b[b.length-3]^=1;await rejects(()=>synthesize([b]))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
