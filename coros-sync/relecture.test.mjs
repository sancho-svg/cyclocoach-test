import test from 'node:test';
import assert from 'node:assert/strict';
import {example} from './indoor-fixture.mjs';
import {oneRide,paris} from './sortie.mjs';
import {compare,witness,consolidate} from './relecture.mjs';
const epoch=1531065600000;
async function trial({missing=false,km='10.00',code=201,sub=6,kcal=360,hr=123,indoor=true}={}){
 const calls=[];
 const reply=text=>({content:[{type:'text',text}]});
 const r=await oneRide(paris(epoch),async(name,args)=>{
  calls.push(args);
  if(name==='querySportRecords')return reply('Indoor (1 records)\nTime Window: startTimestamp=1531065600 | endTimestamp=1531067600\nLabelId: 12345 | SportType: '+code);
  if(name==='queryActivitySummary')return reply((km===null?'':'Distance: '+km+' km\n')+'Workout Time: 0:30:00\nTotal Time: 0:33:20\nCalories: '+kcal+' kcal\nTraining Load: 24\nAerobic TE: 3.4\nAnaerobic TE: 0.0');
  return {content:[{type:'resource',resource:{blob:Buffer.from(example({sub,hr,missing})).toString('base64')}}]};
 },epoch+9999999,indoor);
 return {r,calls};
}
test('indoor filter, limited download and extra fields',async()=>{
 const {r,calls}=await trial();assert.equal(r.status,'FIT-VERIFIE');
 assert.deepEqual(calls[0].sportTypeCodes,[201]);assert.equal(calls[2].sportType,201);
 assert.equal(calls[2].limit,1);const c=r.candidate;
 assert.deepEqual([c.load,c.aerobic,c.anaerobic],[24,3.4,0]);
 assert.equal(consolidate(c.fit,c.fit,c.summary).kcal,360);
});
test('indoor cannot be substituted with road and vice versa',async()=>{
 assert.equal((await trial({code:200})).calls.length,1);
 assert.equal((await trial({indoor:false})).calls.length,1);
 assert.equal((await trial({sub:7})).r.status,'FIT-DIVERGENCE');
 assert.ok(!(await trial({sub:7,code:200,indoor:false})).r.candidate);
});
test('summary conflict cannot enter storage',async()=>{
 const {r}=await trial({kcal:380});assert.equal(r.status,'FIT-ECART-KCAL');assert.ok(!r.candidate);
});
test('R8C2 evidence covers record changes while ignoring creation time',async()=>{
 const ref=await witness(example());
 assert.notEqual(ref,await witness(example()));
 assert.equal(await compare(example({created:900000042}),ref),'ARCHIVE-OK');
 assert.equal(await compare(example({hr:120}),ref),'ECART');
 assert.equal(await compare(example(),'none'),'SANS-REF');
 await assert.rejects(compare(example(),'x'));
});
test('a different record cannot pass the reread or energy checks',async()=>{
 const a=(await trial()).r.candidate,b=(await trial({hr:130})).r.candidate;
 assert.throws(()=>consolidate(a.fit,b.fit,a.summary));
 assert.throws(()=>consolidate(a.fit,a.fit,{...a.summary,kcal:390}));
});
test('missing indoor distance stays unknown despite missing or zero summary',async()=>{
 for(const km of [null,'0.00']){
  const {r}=await trial({missing:true,km});assert.equal(r.status,'FIT-SANS-DISTANCE');
  assert.equal(r.display.distance,null);assert.equal(r.candidate.fit.distanceCm,null);
  assert.equal(r.display.kcal,360);
 }
});
test('positive distance versus absent data or malformed summary cannot match',async()=>{
 assert.equal((await trial({missing:true})).r.status,'FIT-DIVERGENCE');
 assert.equal((await trial({km:null})).r.status,'FIT-DIVERGENCE');
 for(const km of ['unavailable','0 km\nDistance: 0']){
  const r=await trial({missing:true,km});assert.equal(r.r.status,'RESUME-INCOMPLET');assert.equal(r.calls.length,2);
 }
});
