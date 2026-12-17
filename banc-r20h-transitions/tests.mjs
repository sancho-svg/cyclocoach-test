import test from 'node:test';
import assert from 'node:assert/strict';
import {TransitionMonitor,display} from './transition.mjs';
import {predict,fitInputs,phoneInputs,joinFit,compare} from './evaluate.mjs';
import {synthetic,simulation} from './scenarios.mjs';
import {latency,scenarios} from './latency.mjs';
const fix=(i,grade=5)=>({t:i*1000,d:5*i,z:100+5*i*grade/100,eligible:true,verticalAccuracy:null});
function warm(grade=5){
 const g=new TransitionMonitor();for(let i=0;i<=50;i++)g.observe(fix(i,grade),1000*i);return g;
}
test('constant grade, flat, negative and decimal sign; no false zero',()=>{
 for(const z of [-5,0,.4,5,12]){
 const r=warm(z).read(50000);assert.ok(Math.abs(r.value-z)<1e-8);
 assert.equal(r.spanM,200);assert.equal(r.changing,false);
 assert.equal(display(r).text,z===0?'≈ faible':'≈ '+(z<0?'−':'+')+Math.abs(z).toFixed(1).replace('.',',')+' %');
 }
});
test('waits for complete distance, announces scope',()=>{
 const g=new TransitionMonitor();for(let i=0;i<20;i++)assert.equal(g.observe(fix(i),i*1000).value,null);
 assert.equal(g.observe(fix(20),20000).spanM,100);
 assert.match(display(g.read(20000)).note,/100 m/);
});
test('no future observations used, absolute elevation shift invariant',()=>{
 const s=synthetic(0,5),a=predict(s);assert.deepEqual(a.slice(0,84),predict(s.slice(0,84)));
 const b=predict(s.map(p=>({...p,z:p.z+100})));for(let i=0;i<a.length;i++)assert.equal(a[i].fresh,b[i].fresh);
});
test('no stale value on pause, missing altitude, jump or returning good reading',()=>{
 for(const patch of [{eligible:false},{d:250},{d:500},{z:500},{z:null},{z:NaN},{verticalAccuracy:2},{verticalAccuracy:undefined},{t:50000},{t:49000},{t:60000}]){
 const g=warm();assert.equal(g.observe({...fix(51),...patch},51000).value,null);assert.equal(g.observe(fix(52),52000).value,null);
 }
});
test('clock and sample age, missing GPS and expiry',()=>{
 const g=warm();assert.equal(g.read(54001).value,null);assert.equal(g.read(51000).value,null);
 assert.equal(warm().observe(fix(51),56000).value,null);assert.equal(warm().read(49000).value,null);
 assert.equal(warm().observe(null,51000).value,null);assert.equal(warm().observe(fix(56),56000).value,null);
});
test('repainting never consumes a fix or creates a new measurement',()=>{
 const g=warm(),v=g.read(50100);v.value=99;assert.equal(g.read(50100).value,5);assert.equal(g.read(53000).value,5);
});
test('estimate and previous values cannot authorize cadence, voice or guidance',()=>{
 const g=new TransitionMonitor();for(const f of simulation()){
 const r=g.observe(f,f.t);for(const k of ['qualified','productionApproved','voiceAllowed','navigationAuthorized'])assert.equal(r[k],false);
 assert.equal(r.target,null);assert.equal(display(r).target,null);if(!f.eligible)assert.equal(display(r).text,'—');
 }
});
test('invalid presentation cannot display an alleged qualification',()=>{
 const r=warm().read(50000);for(const bad of [{qualified:true},{productionApproved:true},{approximate:false},{value:Infinity},{value:26},{target:[90,92]},{spanM:10}])assert.equal(display({...r,...bad}).text,'—');
});
test('step transition without advance warning; no change signal on steady grade',()=>{
 const p=predict(synthetic(0,5));assert.ok(!p.slice(0,61).some(x=>x.change));assert.ok(p.slice(61,90).some(x=>x.change));assert.ok(!p.slice(100,120).some(x=>x.change));
});
test('descent is eventually negative, suspect reversal is blanked',()=>{
 const p=predict(synthetic(5,-4));assert.ok(p.some(x=>x.reason==='reversal'));assert.ok(p.some(x=>x.fresh< -3.5));
});
test('response measured at multiple speeds without manufacturing short ramp results',()=>{
 const r=latency(0,5,5);assert.ok(r.fresh.halfway.seconds>0&&r.fresh.halfway.seconds<r.old.halfway.seconds);
 assert.equal(latency(0,5,5,40).fresh.settled,null);assert.equal(scenarios().length,28);
});
test('phone source requires known movement, valid speed and recent fix',()=>{
 const r={ageMs:150,utcMs:2000,classification:'moving',accuracy:5,nativeKmh:20,shadow:{qualifiedDistanceM:4},altitude:101,altitudeAccuracy:null};
 assert.equal(phoneInputs([r])[0].t,1850);
 for(const patch of [{ageMs:5000},{accuracy:16},{nativeKmh:0},{nativeKmh:91},{classification:'stopped'},{shadow:null}])assert.equal(phoneInputs([{...r,...patch}])[0].eligible,false);
});
test('FIT comparison rejects missing positions and broken distance',()=>{
 const rows=Array.from({length:80},(_,i)=>({time:i,lat:48+i*.000045,lon:1,distance:i*5,alt:i/4}));
 rows[35].lat=null;const inputs=fitInputs(rows);assert.equal(inputs[35].eligible,false);assert.equal(inputs[36].eligible,false);
 const joined=joinFit(predict(inputs),rows);assert.equal(joined[35].ref,null);assert.equal(joined[34].ref,null);assert.ok(joined[60].ref);
 assert.equal(joinFit(predict(inputs),rows,200).filter(p=>p.ref).length,0);
});
test('aggregate metrics use common support and no false information on missing data',()=>{
 const c=compare([{t:0,old:1,fresh:1,ref:{grade40:1,grade100:2}},{t:1000,old:null,fresh:-1,ref:{grade40:1,grade100:1}}]);
 assert.equal(c.fresh.common.n,1);assert.equal(c.fresh.all.opposite,1);assert.equal(c.fresh.newlyAvailable.n,1);assert.equal(c.old.newlyAvailable.median,null);
});
test('the display deadband cannot retain a biased estimate indefinitely',()=>{
 const rows=synthetic(0,5,5),r=predict(rows);
 assert.equal(r.find(x=>x.d===650).fresh,5);
});
