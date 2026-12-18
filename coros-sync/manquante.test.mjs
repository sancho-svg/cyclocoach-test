import {test} from 'node:test';
import assert from 'node:assert/strict';
import {select,downloadMissing} from './manquante.mjs';
import {example} from './indoor-fixture.mjs';
const a={id:'123456789012345678',start:1531065600000,end:1531067600000,sport:200,pending:false};
const b={...a,id:'22',start:a.start-3600000,end:a.end-3600000};
const now=a.end+100000;
const batch=(...completed)=>({completed,pending:0});
const index=(x)=>({schema:'R8F-private-manifest-v1',activities:[{kind:'road',reviewKey:JSON.stringify([x.start/1000-631065600,x.end-x.start,1800000,1000000,2,7,'road'])}]});
test('R21L selects most recent available session, ignores order and exact matches',()=>{
 const old=index({...b,start:b.start-3600000,end:b.end-3600000});
 for(const rows of [[a,b],[b,a]])assert.equal(select(batch(...rows),old,now).row.id,a.id);
 assert.equal(select(batch(a,b),index(a),now).row.id,b.id);
 assert.equal(select(batch(a),index(a),now).status,'RIEN-A-AJOUTER');
});
test('R21L overlap, active session, duplicated provider ID or unpublished collection',()=>{
 for(const r of [batch(a,{...a,id:'3'}),batch({...a,pending:true}),batch(a,{...b,id:a.id}),batch({...a,end:now+1})])
  assert.equal(select(r,index(b),now).status,'A-REVOIR');
 assert.equal(select(batch(a),null,now).status,'INDEX');
 assert.equal(select(batch({...a,sport:201}),index(a),now).status,'A-REVOIR');
});
test('R21L no download for unknown candidate, pending list or invalid selection',async()=>{
 for(const row of [{...a,id:'25'},{...a,end:now+1000},{...a,sport:201}]){
  let count=0;
  const r=await downloadMissing(batch(a),()=>count++,()=>({status:'CANDIDATE',row}),now);
  assert.equal(count,0);assert.equal(r.status,'A-REVOIR');
 }
});
async function run(sport,sub,category=true){
 const calls=[],rows=batch({...a,sport});
 const send=async(method,args)=>{
  calls.push([method,args]);
  if(method==='queryActivitySummary')return {content:[{type:'text',text:category?'Workout Time: 0:30:00\nDistance: 10.00 km\nTotal Time: 0:33:20\nCalories: 360 kcal':'no'}]};
  return {content:[{type:'resource',resource:{blob:Buffer.from(example({sub})).toString('base64')}}]};
 };
 const r=await downloadMissing(rows,send,x=>select(x,index(b),now),now);return {r,calls};
}
test('R21L single summary and FIT for selected activity, preserves long IDs',async()=>{
 for(const [sport,sub] of [[200,7],[201,6]]){
  const {r,calls}=await run(sport,sub);
  assert.equal(r.status,'FIT-VERIFIE');assert.equal(r.candidate.summary.id,a.id);
  assert.deepEqual(calls,[['queryActivitySummary',{labelId:a.id,sportType:sport}],['downloadActivityFitFiles',{labelId:a.id,sportType:sport,limit:1}]]);
 }
});
test('R21L wrong discipline or partial summary cannot reach the local writer',async()=>{
 assert.equal((await run(200,6)).r.candidate,undefined);
 const invalid=await run(201,6,false);assert.equal(invalid.calls.length,1);assert.equal(invalid.r.candidate,undefined);
});
