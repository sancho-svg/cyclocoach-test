import {describeGlobal} from './global.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const fit=o=>new Uint8Array(qualifiedFixture(o)),ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)};
async function rejects(f){let no=false;try{await f()}catch{no=true}ok(no,'Refus attendu')}
export async function runTests(){const checks=[];const test=async(name,f)=>{try{await f();checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 await test('Distances, durées et moyennes connues',async()=>{const v=await describeGlobal(fit({}));ok(v.declared.distanceMeters===600&&v.declared.ascentMeters===30&&v.declared.meanSpeedKmh===21.6&&v.observed.seconds===100&&v.observed.coveragePercent===100&&v.observed.heart.mean===130&&v.observed.cadence.mean===90&&v.observed.speed.mean===21.6)});
 await test('Pauses exclues des mesures',async()=>{const v=await describeGlobal(fit({elapsed:100,timer:80,windows:[[0,40],[60,100]],edit:p=>({...p,hr:p.i>40&&p.i<60?200:130})}));ok(v.observed.timerVerified&&v.observed.seconds===80&&v.observed.heart.mean===130&&v.observed.quality.outsideTimerPairs===20)});
 await test('Sans événements timer : aucune moyenne extrapolée',async()=>{const v=await describeGlobal(fit({events:false}));ok(!v.observed.timerVerified&&v.observed.seconds===0&&v.observed.heart.mean===null&&v.declared.meanHeart===130)});
 await test('Durée timer contradictoire : observations non qualifiées',async()=>{const v=await describeGlobal(fit({timer:80}));ok(!v.observed.timerVerified&&v.observed.cadence.mean===null)});
 await test('Lacunes non interpolées',async()=>{const v=await describeGlobal(fit({edit:p=>p.i===50?null:p}));ok(v.observed.seconds===98&&v.observed.quality.gapPairs===1)});
 await test('Doublons exclus des deux côtés',async()=>{const v=await describeGlobal(fit({edit:p=>({...p,t:p.i===50?p.t-1:p.t})}));ok(v.observed.quality.duplicates===1&&v.observed.seconds===97)});
 await test('Horodatage absent non interpolé',async()=>{const v=await describeGlobal(fit({edit:p=>({...p,t:p.i===50?null:p.t})}));ok(v.observed.seconds===98&&v.observed.quality.missingTime===1)});
 await test('Cadence nulle distinguée des secondes pédalées',async()=>{const v=await describeGlobal(fit({edit:p=>({...p,cad:p.i<=20?0:90})}));ok(v.observed.zeroCadenceSeconds===20&&v.observed.positiveCadence.seconds===79&&v.observed.positiveCadence.mean===90&&v.observed.cadence.seconds===100)});
 await test('FC et cadence manquantes : aucune invention',async()=>{const v=await describeGlobal(fit({edit:p=>({...p,hr:null,cad:null})}));ok(v.observed.heart.mean===null&&v.observed.cadence.mean===null&&v.observed.speed.mean===21.6)});
 await test('Type indoor distingué, aucune note ni apprentissage',async()=>{const v=await describeGlobal(fit({sub:6}));ok(v.preview.kind==='indoor'&&!v.persisted&&!v.associationAuthorized&&!v.phaseAttributionAuthorized&&!v.learningEligible&&v.officialScore===null)});
 await test('CRC incorrect refusé et original inchangé',async()=>{const b=fit({}),c=b.slice();await describeGlobal(b);ok(b.every((x,i)=>x===c[i]));b[b.length-3]^=1;await rejects(()=>describeGlobal(b))});
 await test('Interruption refusée',()=>rejects(()=>describeGlobal(fit({}),{active:()=>false})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
