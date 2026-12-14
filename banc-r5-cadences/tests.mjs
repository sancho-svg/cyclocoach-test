import {compareCadences,inspectCadences,diagnostic} from './cadences.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const fit=o=>new Uint8Array(qualifiedFixture(o)),ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)};
async function rejects(f){let no=false;try{await f()}catch{no=true}ok(no,'Refus attendu')}
export async function runTests(){const checks=[];const test=async(name,f)=>{try{await f();checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 await test('Cadence 90–94, pente 5 %, VAM et FC appariée',async()=>{const v=await inspectCadences(fit({})),g=v.summary.groups[0];ok(g.cadence==='90–94'&&g.slope==='5–6 %'&&g.seconds===99&&g.speedKmh===21.6&&g.vam>1075&&g.vam<1085&&g.heart===130&&Math.abs(g.vamPerHeart-8.31)<.05&&g.sampleSufficientForDisplay)});
 await test('Deux cadences distinctes, bloc mixte écarté',async()=>{const v=await inspectCadences(fit({edit:p=>({...p,cad:p.i<50?85:95})}));ok(v.summary.groups.length===2&&v.summary.groups[0].cadence==='85–89'&&v.summary.groups[1].cadence==='95–99'&&v.summary.acceptedSeconds===90)});
 await test('Limites de classes 89/90 et 94/95',async()=>{for(const [cad,name] of [[89,'85–89'],[90,'90–94'],[94,'90–94'],[95,'95–99'],[59,'1–59'],[120,'120+']])ok((await inspectCadences(fit({cad}))).summary.groups[0].cadence===name)});
 await test('Cadence nulle ou absente : aucun groupe',async()=>{for(const cad of [0,null])ok((await inspectCadences(fit({edit:p=>({...p,cad})}))).summary.acceptedSeconds===0)});
 await test('Descente exclue et plat sans VAM',async()=>{ok((await inspectCadences(fit({grade:-5}))).summary.groups.length===0);ok((await inspectCadences(fit({grade:0}))).summary.groups[0].vam===null)});
 await test('FC absente : vitesse et VAM sans ratio',async()=>{const g=(await inspectCadences(fit({edit:p=>({...p,hr:null})}))).summary.groups[0];ok(g.vam>0&&g.heart===null&&g.vamPerHeart===null)});
 await test('Échantillon court signalé',async()=>{const g=(await inspectCadences(fit({elapsed:20}))).summary.groups[0];ok(!g.sampleSufficientForDisplay&&g.seconds===18)});
 await test('Pauses et marges provisoires exclues',async()=>{const v=await inspectCadences(fit({timer:80.5,windows:[[0,40],[60,100]]}));ok(v.mode==='provisional-interior'&&v.summary.acceptedSeconds===72&&!v.strictTimerVerified)});
 await test('Chronomètre refusé et activité non route',async()=>{for(const opts of [{events:false},{sub:6},{sub:58}])ok((await inspectCadences(fit(opts))).summary.groups.length===0)});
 await test('Pas de traversée de fenêtres jointives',()=>{const rows=Array.from({length:17},(_,i)=>({time:i,distance:i*6,alt:100+i*.3,hr:130,cadence:90}));ok(compareCadences(rows,[[0,8],[8,16]],16).acceptedSeconds===0)});
 await test('Lacunes et doublons interrompent les blocs',async()=>{const v=await inspectCadences(fit({edit:p=>p.i===50?null:p.i===70?{...p,t:p.t-1}:p}));ok(v.summary.acceptedSeconds<99)});
 await test('Aucune prescription, donnée privée ou apprentissage',async()=>{const v=await inspectCadences(fit({})),d=diagnostic(v);ok(v.optimalCadence===null&&v.officialScore===null&&!v.learningEligible&&!v.persisted&&!d.optimalCadenceDetermined&&Object.keys(d).sort().join(',')==='associationAuthorized,crcVerified,learningEligible,mode,observationsAvailable,ok,optimalCadenceDetermined,persisted,phaseAttributionAuthorized,roadEligible,strictTimerVerified')});
 await test('CRC et interruption refusés, octets intacts',async()=>{const b=fit({}),c=b.slice();await inspectCadences(b);ok(b.every((x,i)=>x===c[i]));await rejects(()=>inspectCadences(b,{active:()=>false}));b[b.length-3]^=1;await rejects(()=>inspectCadences(b))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
