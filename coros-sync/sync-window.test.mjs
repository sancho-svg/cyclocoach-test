import test from 'node:test';
import assert from 'node:assert/strict';
import {initialWindow,plan,accept,acknowledge} from './sync-window.mjs';
const now=Date.parse('2026-12-18T12:00Z'), ms=Date.parse;
const row=(id='1',start=ms('2026-12-17T10:00Z'),pending=false)=>({id,sport:200,start,end:pending?0:start+3600000,pending});
const scan=(s,rows,time=now)=>accept(s,plan(s,time,true),{status:'COMPLETE',rows},time);
const evidence={fitCRC:true,sha256Verified:true,originalReadback:true,identityVerified:true};
test('R21O initial Paris window and offline remain local',()=>{
 assert.deepEqual(plan(initialWindow(),now,true),{status:'SCAN',first:'2026-12-12',last:'2026-12-18'});
 assert.equal(plan(initialWindow(),now,false).status,'LOCAL_ONLY');
});
test('R21O Paris date near midnight and DST',()=>{
 assert.equal(plan(initialWindow(),ms('2026-03-29T22:30Z'),true).last,'2026-03-30');
});
test('R21O interrupted scan never moves coverage',()=>{
 const s=initialWindow(),p=plan(s,now,true);
 assert.equal(accept(s,p,{status:'PARTIAL',rows:[row()]},now).state,s);
});
test('R21O catch-up after absence bounded with overlap',()=>{
 const s=scan(initialWindow(),[]).state,p=plan(s,ms('2027-01-05T12:00Z'),true);
 assert.deepEqual(p,{status:'SCAN',first:'2026-12-17',last:'2026-12-23'});
 const next=accept(s,p,{status:'COMPLETE',rows:[]},ms('2027-01-05T12:00Z')).state;
 assert.equal(plan(next,ms('2027-01-05T12:00Z'),true).first,'2026-12-22');
});
test('R21O complete listing queues unresolved import',()=>{
 const s=scan(initialWindow(),[row()]).state;
 assert.equal(s.covered,'2026-12-18');assert.equal(s.queue[0].phase,'check');
 assert.equal(scan(s,[row()]).state.queue.length,1);
});
test('R21O pending completion retained even after restart',()=>{
 const s=scan(initialWindow(),[row('1',undefined,true)]).state;
 assert.equal(s.queue[0].phase,'pending');
 assert.equal(scan(structuredClone(s),[row()]).state.queue[0].phase,'check');
});
test('R21O pending outside overlap stays visible',()=>{
 const s=scan(initialWindow(),[row('1',ms('2026-12-12T10:00Z'),true)]).state;
 assert.equal(scan(s,[]).state.queue[0].phase,'pending');
});
test('R21O duplicate conflict rejects whole page',()=>{
 const s=initialWindow(),r=row();
 assert.equal(scan(s,[r,{...r,end:r.end+1}]).state,s);
});
test('R21O only verified original marks imported',()=>{
 const s=scan(initialWindow(),[row()]).state;
 assert.equal(acknowledge(s,row(),{...evidence,originalReadback:false}).state,s);
 const a=acknowledge(s,row(),evidence);
 assert.equal(a.status,'VERIFIED');assert.equal(scan(a.state,[row()]).state.queue[0].phase,'verified');
});
test('R21O changed remote identity or disappearance requires review',()=>{
 const s=acknowledge(scan(initialWindow(),[row()]).state,row(),evidence).state;
 assert.equal(scan(s,[{...row(),end:row().end+1}]).state.queue[0].phase,'review');
 assert.equal(scan(s,[]).state.queue[0].phase,'review');
});
test('R21O stale proof cannot resolve changed identity',()=>{
 const s=scan(initialWindow(),[row()]).state;
 assert.equal(acknowledge(s,{...row(),end:row().end+1},evidence).state,s);
});
test('R21O malformed or out-of-range data and clock rollback refused',()=>{
 const s=initialWindow();
 assert.equal(scan(s,[row('1',ms('2026-12-01T10:00Z'))]).state,s);
 assert.equal(scan(s,[{...row(),extra:'fiction'}]).state,s);
 assert.equal(plan(scan(s,[]).state,ms('2026-12-17T12:00Z'),true).status,'CHECK_CLOCK');
});
