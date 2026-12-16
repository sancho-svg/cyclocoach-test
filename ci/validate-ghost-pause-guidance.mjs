import assert from 'node:assert/strict';
import {createPauseSimulation} from '../banc-r18r-fantome-pause-guidee/pause.mjs';
const plan={episode:{source:'simulation-fixture',lowerMs:61000,upperMs:61000,cause:'voluntary-rest',causeVerified:true},site:{source:'simulation-fixture',safeZoneReviewed:true,stopLocationVerified:true,trafficExcluded:true,id:'synthetic-site',alongM:500},durationQualified:true};
let n=0;const test=f=>{f();n++};
const input=(t,x,v,over={})=>({monoMs:t*1000,alongM:x,speedMps:v,accuracyM:3,fresh:true,ordered:true,siteSafeNow:true,...over});
function create(over={}){return createPauseSimulation({...plan,...over})}
function arrived(){const e=create();e.update(input(0,440,5));e.update(input(1,500,0));e.update(input(2,500,0));e.update(input(3,500,0));const a=e.update(input(4,500,0));assert.equal(a.state,'countdown');assert.equal(a.remainingMs,61000);return e}
test(()=>assert.equal(create({episode:{...plan.episode,lowerMs:60000,upperMs:60000}}).status,'not-qualified'));
test(()=>assert.equal(create({episode:{...plan.episode,lowerMs:59000,upperMs:61000}}).status,'not-qualified'));
test(()=>assert.equal(create({episode:{...plan.episode,cause:'traffic',causeVerified:true}}).status,'not-qualified'));
test(()=>assert.equal(create({site:{...plan.site,safeZoneReviewed:false}}).status,'not-qualified'));
test(()=>assert.equal(create({durationQualified:false}).status,'not-qualified'));
test(()=>{const e=create();assert.equal(e.update(input(0,300,5)).announcement,null);const a=e.update(input(1,430,5));assert.equal(a.announcement,'approach-pause');assert.equal(a.automaticStopAuthorized,false);assert.equal(e.update(input(2,450,5)).announcement,null)});
test(()=>{const e=create();assert.equal(e.update(input(0,440,5,{siteSafeNow:false})).state,'comparison-suspended')});
test(()=>{const e=create();e.update(input(0,440,5));assert.equal(e.update(input(1,530,5)).reason,'site-passed')});
test(()=>{const e=create();e.update(input(0,440,5));assert.equal(e.update(input(1,500,1)).remainingMs,null);assert.equal(e.update(input(2,500,0)).state,'confirming-stop');e.update(input(3,500,0));assert.equal(e.update(input(4,500,1)).state,'await-stop');assert.equal(e.update(input(5,500,0)).state,'confirming-stop');assert.equal(e.update(input(6,500,0)).remainingMs,null)});
test(()=>{const e=arrived();const a=e.update(input(5,500,0));assert.equal(a.remainingMs,60000);assert.equal(a.announcement,null)});
test(()=>{const e=arrived();assert.equal(e.update(input(5,500,2)).reason,'premature-departure');assert.equal(e.update(input(6,500,0)).state,'comparison-suspended')});
test(()=>{const e=arrived();assert.equal(e.update(input(5,500,0,{traffic:true})).reason,'safety-or-traffic')});
test(()=>{const e=arrived();assert.equal(e.update(input(5,500,0,{unsafe:true})).announcement,null)});
test(()=>{const e=arrived();assert.equal(e.update(input(5,500,0,{fresh:false})).reason,'unqualified-observation')});
test(()=>{const e=arrived();assert.equal(e.update(input(7,500,0)).reason,'observation-gap')});
test(()=>{const e=arrived();assert.equal(e.update(input(4,500,0)).reason,'non-monotonic-clock')});
test(()=>{const e=arrived();assert.equal(e.interrupt().reason,'interrupted')});
function expired(){const e=arrived();let q;for(let t=5;t<=65;t++)q=e.update(input(t,500,0));assert.equal(q.state,'wait-safe-resume');assert.equal(q.announcement,'pause-complete-when-safe');return e}
test(()=>{const e=expired();const a=e.update(input(66,500,0));assert.equal(a.state,'wait-safe-resume');assert.equal(a.announcement,null);assert.equal(a.remainingMs,0)});
test(()=>{const e=expired();assert.equal(e.update(input(66,502,2)).reason,'resume-unqualified')});
test(()=>{const e=expired();const a=e.update(input(66,502,2,{resumeSafe:true}));assert.equal(a.state,'completed');assert.equal(a.comparisonRevalidationRequired,true);assert.equal(a.comparisonSuspended,true);assert.equal(a.activePrescription,false)});
test(()=>{const e=expired();assert.equal(e.update(input(66,500,0,{traffic:true})).state,'comparison-suspended')});
console.log('R18R : '+n+'/'+n+' contrôles de pause guidée simulée.');
