import test from 'node:test';
import assert from 'node:assert/strict';
import {example} from '../banc-r21a-bilan-coros/fixture.mjs';
import {oneRide,paris,dayOK} from './sortie.mjs';
const start=1531065600,day=paris(start*1000),now=(start+8100)*1000;
const list='Sport Records — '+day+' to '+day+' (1 records)\n1. Cycling — '+day+'\n Time Window: startTimestamp='+start+' | endTimestamp='+(start+2000)+'\n LabelId: 123456789012345678 | SportType: 200';
const summary='Cycling Activity Details\nWorkout Time: 0:30:00\nDistance: 10.00 km\nTotal Time: 0:33:20\nCalories: 360 kcal';
const file={type:'resource',resource:{blob:Buffer.from(example()).toString('base64')}};
async function run({a=list,b=summary,parts=[file],asOf=now,when=day,fail=false}={}){
 const calls=[];
 const r=await oneRide(when,async(name,args)=>{
  calls.push([name,args]);if(fail)throw Error('not-for-export');
  if(name==='downloadActivityFitFiles')return {content:parts};
  return {content:[{type:'text',text:JSON.stringify(name==='querySportRecords'?a:b)}]};
 },asOf);
 return {r,calls};
}
test('exactly one ride, ID without numeric coercion and single FIT request',async()=>{
 const {r,calls}=await run();assert.equal(r.status,'FIT-VERIFIE');assert.equal(r.display.rate,720);
 assert.equal(calls.length,3);assert.deepEqual(calls[0][1].sportTypeCodes,[200]);
 assert.equal(calls[0][1].startDate,calls[0][1].endDate);
 assert.deepEqual(calls[2],['downloadActivityFitFiles',{sportType:200,labelId:'123456789012345678',limit:1}]);
 assert.doesNotMatch(JSON.stringify(r),/123456789012345678|blob|latitude|labelId/);
});
test('date and Paris boundaries',async()=>{
 assert.equal(paris(Date.parse('2025-01-02T23:15:00Z')),'2025-01-03');
 assert.equal(dayOK('2025-02-29'),false);
 for(const when of ['invalid','2099-12-30',''])assert.equal((await run({when})).calls.length,0);
});
test('no file on zero, multiple or ambiguous identifiers',async()=>{
 for(const a of ['No records found',list.replace('1 records','2 records'),list+'\nLabelId: 11 | SportType: 200',list.replace('SportType: 200','SportType: 201'),'']){
  assert.equal((await run({a})).calls.length,1);
 }
});
test('no file when date is wrong or session has not ended',async()=>{
 assert.equal((await run({asOf:start*1000+1000})).calls.length,1);
 assert.equal((await run({when:'2017-02-01'})).calls.length,1);
});
test('unreadable or inconsistent summary blocks download',async()=>{
 for(const b of ['no summary',summary.replace('0:33:20','0:44:00'),summary+'\nDistance: 5.00 km'])
  assert.equal((await run({b})).calls.length,2);
});
test('no second attempt after a bad file or URL response',async()=>{
 for(const parts of [[file,file],[],[{type:'text',text:'https://example.org/file.fit'}],[{type:'resource',resource:{blob:'AAAA'}}]]){
  const {r,calls}=await run({parts});assert.equal(calls.length,3);assert.ok(!r.display);
 }
});
test('different activity or indoor file discarded',async()=>{
 for(const opt of [{sub:6},{start:900000090}]){
  const {r}=await run({parts:[{type:'resource',resource:{blob:Buffer.from(example(opt)).toString('base64')}}]});
  assert.equal(r.status,'FIT-DIVERGENCE');assert.ok(!r.display);
 }
});
test('conflicting calories never added or shown as agreement',async()=>{
 const {r}=await run({b:summary.replace('360 kcal','380 kcal')});assert.equal(r.status,'FIT-ECART-KCAL');assert.equal(r.display.kcal,null);
});
test('no raw failure output',async()=>assert.deepEqual((await run({fail:true})).r,{status:'LISTE-ECHEC'}));
