import test from 'node:test';
import assert from 'node:assert/strict';
import {scanFixture} from './sync-scan.mjs';
import {initialWindow} from './sync-window.mjs';
const now=Date.parse('2026-12-18T12:00Z');
const text=t=>({content:[{type:'text',text:t}]});
const empty=text('No sport records found');
const pending=text('Sport records (1 record)\n1. LabelId: 7 | SportType: 200\nstartTimestamp=1797501600 | endTimestamp=0');
const complete=text('Sport records (1 record)\n1. LabelId: 7 | SportType: 200\nstartTimestamp=1797501600 | endTimestamp=1797505200');
test('R21O scan bridge keeps pending identity and handles completion',async()=>{
 const a=await scanFixture(initialWindow(),now,true,async()=>pending);
 assert.equal(a.status,'ACCEPTED');assert.equal(a.state.queue[0].phase,'pending');
 const b=await scanFixture(a.state,now,true,async()=>complete);
 assert.equal(b.status,'ACCEPTED');assert.equal(b.state.queue[0].phase,'check');
});
test('R21O scan bridge splits truncated range with bounded requests',async()=>{
 const seen=[];
 const a=await scanFixture(initialWindow(),now,true,async x=>{
  seen.push([x.startDate,x.endDate]);return seen.length===1?text('Sport records (20 records)'):empty;
 });
 assert.equal(a.status,'ACCEPTED');assert.equal(a.calls,3);
 assert.deepEqual(seen,[['20261212','20261218'],['20261212','20261215'],['20261216','20261218']]);
});
test('R21O scan bridge aborts when one subrange fails',async()=>{
 let n=0;const state=initialWindow();
 const a=await scanFixture(state,now,true,async()=>{n++;if(n===1)return text('Records (20 records)');if(n===2)return empty;throw Error('offline')});
 assert.equal(a.status,'SCAN_INCOMPLETE');assert.equal(a.state,state);
});
test('R21O scan bridge refuses saturated day',async()=>{
 const state=initialWindow();
 const a=await scanFixture(state,now,true,async()=>text('Records (20 records)'));
 assert.equal(a.status,'SCAN_INCOMPLETE');assert.equal(a.state,state);assert.ok(a.calls<=13);
});
test('R21O scan bridge offline never invokes transport',async()=>{
 let calls=0;const state=initialWindow();
 const a=await scanFixture(state,now,false,async()=>{calls++;return empty});
 assert.equal(a.status,'LOCAL_ONLY');assert.equal(a.state,state);assert.equal(calls,0);
});
