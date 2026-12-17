import assert from 'node:assert/strict';
import {createRecorder,inspectTrace,normalizeFix,distance} from '../banc-r18x-fantome-capture-prospective/recorder.mjs';
import {corroborate} from '../banc-r18x-fantome-capture-prospective/corroborate.mjs';
import {roadFixture} from '../banc-r17m-fantome-gps-lacunes/fixture.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
const t=631065600000+1165399200*1000;
const fix=(sec,{lat=49,lon=.2,accuracy=5,speed=0,stamp=sec}={})=>({timestamp:t+stamp*1000,coords:{latitude:lat,longitude:lon,accuracy,speed}});
function feeder(r,sec,opts){return r.observe(fix(sec,opts),t+sec*1000,(sec+100)*1000)}
function ready(){const r=createRecorder();r.prepare();for(let i=-6;i<=-4;i++)feeder(r,i);return r}
function capture({issue=null,shift=0,skipAt=null}={}){
 const r=ready();assert(r.start(t-4000,true));
 for(let i=-3;i<=104;i++){if(skipAt!==null&&i>=skipAt&&i<skipAt+8)continue;feeder(r,i,{lat:49+Math.max(0,Math.min(i,100))*6/111194.9266+shift,speed:i>0&&i<100?6:0})}
 if(issue)r.flag(issue);assert(r.stop(t+104000,true));return r.snapshot()
}
let n=0;
async function test(name,fn){await fn();n++;console.log('OK',name)}
await test('consent required and ready fixes',()=>{let r=ready();assert(!r.start(t-4000,false));assert(r.start(t-4000,true))});
await test('no start before preparation',()=>assert(!createRecorder().start(t,true)));
await test('stationarity unavailable on poor GPS',()=>{const r=createRecorder();r.prepare();for(let i=0;i<3;i++)feeder(r,i,{accuracy:50});assert(!r.start(t+2000,true))});
await test('moving cannot start',()=>{const r=createRecorder();r.prepare();for(let i=0;i<3;i++)feeder(r,i,{speed:5});assert(!r.start(t+2000,true))});
await test('stale fixes rejected',()=>assert.equal(normalizeFix(fix(0),t+5000),null));
await test('future fixes rejected',()=>assert.equal(normalizeFix(fix(1),t),null));
await test('null island rejected',()=>assert.equal(normalizeFix(fix(0,{lat:0,lon:0}),t),null));
await test('valid isolated observed trace',()=>{const a=capture();assert(inspectTrace(a).continuous);assert.equal(a.points.length,108);assert(!a.referenceApproved)});
await test('long gap disqualifies',()=>assert(!inspectTrace(capture({skipAt:30})).continuous));
await test('visibility loss disqualifies',()=>assert(!inspectTrace(capture({issue:'hidden'})).continuous));
await test('storage failure disqualifies',()=>assert(!inspectTrace(capture({issue:'storage'})).continuous));
await test('network transition disqualifies',()=>assert(!inspectTrace(capture({issue:'network'})).continuous));
await test('no duplicate or regressive acquired timestamps',()=>{const r=ready();r.start(t-4000,true);assert(feeder(r,-3));assert(!feeder(r,-3));assert(!feeder(r,-4));assert.equal(r.count(),1)});
await test('clock jump flagged',()=>{const r=ready();r.start(t-4000,true);r.observe(fix(-3),t-3000,100);assert(r.snapshot().issues.includes('clock'))});
await test('stop not stationary preserved as partial',()=>{const r=ready();r.start(t-4000,true);for(let i=0;i<3;i++)feeder(r,i,{speed:5});assert(r.stop(t+2000,true));assert(r.snapshot().issues.includes('end-uncertain'))});
await test('unfinished trace cannot qualify',()=>{const r=ready();r.start(t-4000,true);assert(!inspectTrace(r.snapshot()).valid)});
await test('invalid coordinate detection on reread',()=>{const a=capture();a.points[2].lat=91;assert(!inspectTrace(a).valid)});
await test('chronology tamper on reread',()=>{const a=capture();a.points[2].t=a.points[1].t;assert(!inspectTrace(a).valid)});
await test('distance geodesic',()=>assert(Math.abs(distance({lat:49,lon:.2},{lat:49+6/111194.9266,lon:.2})-6)<.01));
const f=roadFixture();
await test('same ride must be explicitly confirmed',async()=>assert.equal((await corroborate(capture(),f)).reason,'unconfirmed-association'));
await test('full synthetic independent concordance, never approval',async()=>{const h=await hash(f),q=await corroborate(capture(),f,{sameRideConfirmed:true});assert.equal(q.status,'candidate-for-manual-review');assert.equal(q.matched,101);assert.equal(q.quartersCovered,4);assert(!q.referenceApproved&&!q.routeIdentityProven&&!q.fullSessionReplayProven&&!q.combinedTraceCreated);assert.equal(await hash(f),h);assert(q.originalPreserved)});
await test('phone cannot repair a FIT with missing start and center',async()=>{const q=await corroborate(capture(),roadFixture({edit:p=>({...p,missingGps:p.i<4||p.i>=45&&p.i<55})}),{sameRideConfirmed:true});assert.equal(q.status,'candidate-for-manual-review');assert.equal(q.fitReplayCandidate,false);assert.equal(q.referenceApproved,false);assert(!q.combinedTraceCreated)});
await test('different coordinates refused',async()=>assert.equal((await corroborate(capture({shift:.002}),f,{sameRideConfirmed:true})).reason,'spatial-disagreement'));
await test('phone GPS gap refused',async()=>assert.equal((await corroborate(capture({skipAt:30}),f,{sameRideConfirmed:true})).reason,'phone-incomplete'));
await test('lost end bracket refused',async()=>{const a=capture();a.points=a.points.filter(p=>p.t<t+100000);a.endedAt=t+99000;assert.equal((await corroborate(a,f,{sameRideConfirmed:true})).reason,'phone-does-not-bracket-fit')});
await test('corrupt FIT rejected',async()=>{const b=f.slice(0);new Uint8Array(b)[25]^=1;assert.equal((await corroborate(capture(),b,{sameRideConfirmed:true})).reason,'fit-read-refused')});
await test('anonymity of report',async()=>{const q=await corroborate(capture(),f,{sameRideConfirmed:true});assert(!/latitude|longitude|"lat"|"lon"|startedAt|endedAt|[a-f0-9]{64}/.test(JSON.stringify(q)))});
console.log(n+'/27 tests R18X');assert.equal(n,27);
