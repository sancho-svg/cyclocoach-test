import test from 'node:test';
import assert from 'node:assert/strict';
import {week,scan,preview} from './semaine.mjs';
const date=Date.parse('2025-03-31T12:00Z'),range=week(date),t=date/1000-86400;
const entry=(id='101234567890123456',sport=200,a=t,b=t+1000)=>'Cycling — activity\n Time Window: startTimestamp='+a+' | endTimestamp='+b+'\n LabelId: '+id+' | SportType: '+sport;
const response=text=>({content:[{type:'text',text}]});
const list=rows=>response('Sport Records ('+rows.length+' records)\n'+rows.map((r,i)=>(i+1)+'. '+r).join('\n'));
const run=(items)=>scan(range,async()=>list(items),date);
const a=entry(),b=entry('22',201,t-5000,t-3000);
const manifest={schema:'R8F-private-manifest-v1',activities:[{kind:'road',reviewKey:JSON.stringify([t-631065600,1000120,950000,1200000,2,7,'road'])}]};
test('Paris calendar, daylight changes and year rollover',()=>{
 assert.deepEqual(range,{first:'2025-03-25',last:'2025-03-31'});
 assert.deepEqual(week(Date.parse('2025-12-31T23:15Z')),{first:'2025-12-26',last:'2026-01-01'});
});
test('date bounds, fixed sport filter and no implicit FIT',async()=>{
 const calls=[];const r=await scan(range,async args=>{calls.push(args);return list([a,b])},date);
 assert.deepEqual(calls,[{startDate:'20250325',endDate:'20250331',limit:20,sportTypeCodes:[200,201]}]);
 assert.equal(r.batch.completed[1].id,'101234567890123456');
 assert.deepEqual(preview(r.batch,manifest),{road:1,indoor:1,index:true,pending:0,probablyPresent:1,unmatched:1,toCheck:0});
 assert.deepEqual(preview(r.batch,null),{road:1,indoor:1,index:false,pending:0});
});
test('zero results distinguished from a malformed or denied page',async()=>{
 for(const r of [list([]),response('No sport records found')])assert.equal((await scan(range,()=>r,date)).batch.completed.length,0);
 for(const r of [null,{isError:true},response(''),response('Sport Records (1 records)')])assert.equal((await scan(range,()=>r,date)).batch,undefined);
});
test('ambiguous and malformed rows do not create candidates',async()=>{
 for(const item of [a+'\n'+a,entry('11',202),'no fields',entry('11',200,t-900000,t-800000),entry('11',200,t,t-30)]){
  assert.equal((await run([item])).batch,undefined);
 }
});
test('ongoing and future sessions are deferred',async()=>{
 const r=await run([entry('100',200,t,0),entry('101',201,t,t+100000),a]);
 assert.equal(r.batch.pending,2);assert.equal(r.batch.completed.length,1);
});
test('duplicate merged only when id and timestamps match, different details rejected',async()=>{
 assert.equal((await run([a,a])).batch.completed.length,1);
 assert.equal((await run([a,entry('101234567890123456',201)])).status,'IDENTITE');
});
test('overlapping activities sent to review, never counted as missing',async()=>{
 const s=preview((await run([a,entry('44',200,t+500,t+1200)])).batch,manifest);
 assert.equal(s.toCheck,2);assert.equal(s.unmatched,0);
});
test('changed time, duration or sport requires review',async()=>{
 for(const row of [entry('55',201),entry('55',200,t+1),entry('55',200,t,t+1003)]){
  assert.equal(preview((await run([row])).batch,manifest).toCheck,1);
 }
});
test('truncated result split by whole dates',async()=>{
 const calls=[];const r=await scan(range,args=>{
  calls.push([args.startDate,args.endDate]);
  return calls.length===1?response('Sport Records (20 records)'):calls.length===2?list([]):list([a]);
 },date);
 assert.equal(r.status,'LISTE-OK');assert.equal(r.batch.completed.length,1);
 assert.deepEqual(calls,[['20250325','20250331'],['20250325','20250328'],['20250329','20250331']]);
});
test('saturated day or interrupted subdivision withholds entire result',async()=>{
 assert.equal((await scan(range,()=>({...list([]),nextCursor:'x'}),date)).status,'LIMITE');
 let i=0;
 const r=await scan(range,()=>{if(!i++)return response('Sport Records (20 records)');if(i===2)return list([]);throw Error('private data')},date);
 assert.deepEqual(r,{status:'INTERRUPTION'});
});
test('midnight turnover refuses to expand the authorized window',async()=>{
 let count=0;assert.equal((await scan(range,()=>count++,date+86400000)).status,'PERIODE');
 assert.equal(count,0);
});
