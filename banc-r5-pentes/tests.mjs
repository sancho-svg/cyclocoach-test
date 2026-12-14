import {inspectSlopes,summarize,diagnostic} from './slopes.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
const fit=o=>new Uint8Array(qualifiedFixture(o)),ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)};
async function rejects(f){let no=false;try{await f()}catch{no=true}ok(no,'Refus attendu')}
export async function runTests(){const checks=[];const test=async(name,f)=>{try{await f();checks.push({name,ok:true})}catch(e){checks.push({name,ok:false,error:String(e)})}};
 const bin=(v,i=4)=>v.summary.bins[i];
 await test('Pente 5 %, vitesse, VAM et FC appariée',async()=>{const v=await inspectSlopes(fit({})),b=bin(v);ok(b.blocks===11&&b.seconds===99&&b.speedKmh===21.6&&Math.abs(b.vam-1080)<5&&b.heart===130&&Math.abs(b.vamPerHeart-8.31)<.05&&b.cadence===90)});
 await test('Plat et descente : aucune VAM de montée',async()=>{for(const [grade,i] of [[0,1],[-5,0]]){const b=bin(await inspectSlopes(fit({grade})),i);ok(b.blocks>0&&b.vam===null&&b.vamPerHeart===null)}});
 await test('Classes de pente distinctes',async()=>{for(const [grade,i] of [[1.5,2],[3.5,3],[7.5,5],[9.5,6],[12,7]])ok(bin(await inspectSlopes(fit({grade})),i).blocks>0)});
 await test('Pauses et marges provisoires exclues',async()=>{const v=await inspectSlopes(fit({timer:80.5,windows:[[0,40],[60,100]]}));ok(v.mode==='provisional-interior'&&v.summary.seconds===72&&!v.strictTimerVerified)});
 await test('Chronomètre refusé : aucun segment',async()=>{const v=await inspectSlopes(fit({events:false}));ok(v.summary.seconds===0)});
 await test('Indoor et virtuel non assimilés à la route',async()=>{for(const sub of [6,58,0]){const v=await inspectSlopes(fit({sub}));ok(!v.eligible&&v.summary.seconds===0)}});
 await test('Altitude et distance absentes : aucun calcul',async()=>{for(const field of ['alt','d'])ok((await inspectSlopes(fit({edit:p=>({...p,[field]:null})}))).summary.seconds===0)});
 await test('FC absente : VAM disponible mais ratio absent',async()=>{const b=bin(await inspectSlopes(fit({edit:p=>({...p,hr:null})})));ok(b.vam>0&&b.heart===null&&b.vamPerHeart===null)});
 await test('Lacunes et doublons interrompent les blocs',async()=>{const v=await inspectSlopes(fit({edit:p=>p.i===50?null:p.i===70?{...p,t:p.t-1}:p}));ok(v.summary.seconds<99&&v.summary.discardedPairs>0)});
 await test('Sauts et distance inversée exclus',()=>{const rows=Array.from({length:20},(_,i)=>({time:i,distance:i*6,alt:100+i*30,hr:130,cadence:90}));ok(summarize(rows,[[0,19]],19).seconds===0);rows.forEach((r,i)=>{r.alt=100;r.distance=200-i*6});ok(summarize(rows,[[0,19]],19).seconds===0)});
 await test('Aucun bloc ne traverse deux fenêtres jointives',()=>{const rows=Array.from({length:17},(_,i)=>({time:i,distance:i*6,alt:100+i*.3,hr:130,cadence:90}));ok(summarize(rows,[[0,8],[8,16]],16).seconds===0)});
 await test('Pas de données privées dans le diagnostic',async()=>{const v=await inspectSlopes(fit({})),d=diagnostic(v);ok(Object.keys(d).sort().join(',')==='associationAuthorized,crcVerified,learningEligible,mode,observationsAvailable,ok,persisted,phaseAttributionAuthorized,roadEligible,strictTimerVerified'&&v.officialScore===null&&!v.learningEligible&&!v.persisted)});
 await test('CRC, interruption et intégrité des octets',async()=>{const b=fit({}),c=b.slice();await inspectSlopes(b);ok(b.every((x,i)=>x===c[i]));await rejects(()=>inspectSlopes(b,{active:()=>false}));b[b.length-3]^=1;await rejects(()=>inspectSlopes(b))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
