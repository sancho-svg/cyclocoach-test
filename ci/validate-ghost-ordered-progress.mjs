import assert from 'node:assert/strict';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {roadFixture} from '../banc-r17m-fantome-gps-lacunes/fixture.mjs';
import {distance} from '../banc-r17a-fantome-chronologie/timeline.mjs';
import {createSimulation,prepareNoPauseSimulation} from '../banc-r18q-fantome-progression/match.mjs';
let n=0;const test=(f)=>{f();n++};
const xy=(x,y)=>({lat:49+y/111194.9266,lon:.2+x/(111194.9266*Math.cos(49*Math.PI/180))});
function trace(coords){
 let along=0;const points=coords.map(([x,y],i)=>{const p=xy(x,y);if(i)along+=distance(xy(...coords[i-1]),p);return {...p,alongM:along,elapsedS:i}});
 return {schema:'R17A-ordered-trace-v1',clock:'elapsed',timerStrict:true,pauseS:0,gaps:[],points,elapsedS:points.length-1,lengthM:along};
}
const straight=trace(Array.from({length:201},(_,i)=>[0,i*6]));
const fix=(x,y,t,ext={})=>({...xy(x,y),monoMs:t*1000,accuracyM:3,fresh:true,...ext});
function ready(){const e=createSimulation(straight);assert.equal(e.begin(fix(0,0,0)).status,'aligning');return e}
test(()=>{const e=createSimulation(straight);assert.equal(e.begin(fix(0,60,0)).reason,'start-unqualified');assert.equal(e.state(),'waiting');assert.equal(e.begin(fix(0,0,0,{accuracyM:40})).status,'waiting')});
test(()=>{const e=ready();assert.equal(e.update(fix(0,6,1)).display,null);const q=e.update(fix(0,12,2));assert.equal(q.status,'tracking');assert.ok(Math.abs(q.display.advanceS)<.02);assert.equal(q.activePrescription,false);assert.equal(q.officialResult,false)});
test(()=>{const e=ready();e.update(fix(0,12,1));const q=e.update(fix(0,24,2));assert.ok(q.display.advanceS>1.99);assert.equal(q.display.ghostStatus,'recorded')});
test(()=>{const e=ready();e.update(fix(0,6,2));const q=e.update(fix(0,12,4));assert.ok(q.display.advanceS< -1.99)});
test(()=>{const e=ready();e.update(fix(0,6,1));const q=e.update(fix(0,12,2.5));assert.equal(q.display.ghostStatus,'interpolated')});
test(()=>{const e=ready();e.update(fix(0,6,1));e.update(fix(0,12,2));const q=e.update(fix(0,18,3,{fresh:false}));assert.equal(q.status,'suspended');assert.equal(q.display,null);assert.equal(e.update(fix(0,24,4)).display,null);const r=e.update(fix(0,30,5));assert.equal(r.status,'tracking');assert.equal(r.display.provisional,true)});
test(()=>{const e=ready();e.update(fix(0,6,1));e.update(fix(0,12,2));const q=e.update(fix(100,18,3));assert.equal(q.status,'suspended');assert.equal(q.display,null)});
test(()=>{const e=ready();e.update(fix(0,6,1));assert.equal(e.update(fix(0,0,2)).status,'suspended')});
test(()=>{const e=ready();assert.equal(e.update(fix(0,0,0)).status,'non-comparable');assert.equal(e.update(fix(0,6,1)).display,null)});
test(()=>{const e=ready();assert.equal(e.update(fix(0,60,16)).reason,'continuity-unverified')});
test(()=>{const e=ready();assert.equal(e.update(fix(0,36,6)).reason,'observation-gap');assert.equal(e.state(),'suspended')});
test(()=>{const e=ready();assert.equal(e.update(fix(0,6,1,{detour:true})).reason,'detour');assert.equal(e.update(fix(0,12,2)).display,null)});
test(()=>{const e=ready();assert.equal(e.update(fix(0,6,1,{unsafe:true})).status,'suspended')});
test(()=>{const e=ready();assert.equal(e.interrupt().status,'non-comparable')});
test(()=>{const e=ready();let q;for(let i=1;i<=200;i++)q=e.update(fix(0,6*i,i));assert.equal(q.status,'complete');assert.equal(q.officialResult,false);assert.ok(Math.abs(q.measuredDeltaS)<.02)});
test(()=>{assert.throws(()=>createSimulation({...straight,pauseS:1}),/reference-ineligible/);assert.throws(()=>createSimulation({...straight,gaps:[{}]}),/reference-ineligible/)});
test(()=>{const bad=structuredClone(straight);bad.points[1].alongM=0;assert.throws(()=>createSimulation(bad),/reference-segment/)});
test(()=>{const c=structuredClone(straight);const e=createSimulation(c);c.points[1].lat=0;e.begin(fix(0,0,0));e.update(fix(0,6,1));assert.equal(e.update(fix(0,12,2)).status,'tracking')});
// At the start of a long out-and-back the distant return occurrence must not steal the match.
const loop=trace([...Array.from({length:201},(_,i)=>[0,i*6]),...Array.from({length:200},(_,i)=>[0,(199-i)*6])]);
test(()=>{const e=createSimulation(loop);e.begin(fix(0,0,0));e.update(fix(0,6,1));const q=e.update(fix(0,12,2));assert.ok(q.display.alongM<13)});
// Nearby successive passages at a tight crossing must suppress the delta.
const crossing=trace([[0,0],[0,6],[0,12],[0,18],[0,24],[6,24],[12,24],[12,18],[6,18],[0,18],...Array.from({length:200},(_,i)=>[-6*(i+1),18])]);
test(()=>{const e=createSimulation(crossing);e.begin(fix(0,0,0));e.update(fix(0,6,1));const q=e.update(fix(0,18,3));assert.equal(q.reason,'ambiguous-match');assert.equal(q.display,null)});
const raw=roadFixture({elapsed:360}),expectedHash=await hash(raw),prepared=await prepareNoPauseSimulation({raw,expectedHash});
test(()=>{assert.equal(prepared.status,'simulation-ready');assert.equal(prepared.referenceApproved,false);assert.equal(prepared.activePrescription,false)});
const sparse=roadFixture({elapsed:360,edit:r=>({...r,missingGps:r.i===10})}),s=await prepareNoPauseSimulation({raw:sparse,expectedHash:await hash(sparse)});
test(()=>{assert.equal(s.status,'reference-refused');assert.equal(s.display,null)});
await assert.rejects(prepareNoPauseSimulation({raw,expectedHash:'0'.repeat(64)}),/hash-divergent/);n++;
console.log('R18Q : '+n+'/'+n+' contrôles de progression ordonnée en simulation.');
