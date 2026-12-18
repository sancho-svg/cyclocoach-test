import test from 'node:test';
import assert from 'node:assert/strict';
import {syncStore} from './sync-store.mjs';
const now=Date.parse('2026-12-18T12:00Z');
const text=t=>({content:[{type:'text',text:t}]});
const empty=text('No sport records found');
const complete=text('Sport records (1 record)\n1. LabelId: 7 | SportType: 200\nstartTimestamp=1797501600 | endTimestamp=1797505200');
const evidence={fitCRC:true,sha256Verified:true,originalReadback:true,identityVerified:true};
function memory(){
 let value=null,tail=Promise.resolve();
 return {exclusive(fn){const t=tail.then(fn);tail=t.catch(()=>{});return t},
 async read(){return structuredClone(value)},async cas(rev,next){if((value?.revision??null)!==rev)return false;value=structuredClone(next);return true},
 set(fn){value=fn(value)}};
}
async function ready(m){const s=syncStore(m);assert.equal((await s.initialize()).status,'SAVED');return s}
test('R21P no silent initialisation on opening or scanning',async()=>{
 const m=memory(),s=syncStore(m);let calls=0;
 assert.equal((await s.scan(now,true,()=>{calls++})).status,'MISSING');
 assert.equal(calls,0);assert.equal((await s.snapshot()).status,'MISSING');
 await ready(m);assert.equal((await s.initialize()).status,'EXISTS');
});
test('R21P cursor and queue committed in one record and reopen',async()=>{
 const m=memory(),s=await ready(m);
 assert.equal((await s.scan(now,true,async()=>complete)).status,'SAVED');
 const {record:r}=await syncStore(m).snapshot();assert.equal(r.state.covered,'2026-12-18');assert.equal(r.state.queue[0].phase,'check');
 assert.equal((await s.scan(now,true,async()=>complete)).status,'UNCHANGED');
});
test('R21P partial and offline scan preserves prior record',async()=>{
 const m=memory(),s=await ready(m);const before=await m.read();
 assert.equal((await s.scan(now,true,async()=>{throw Error('offline')})).status,'SCAN_INCOMPLETE');
 assert.equal((await s.scan(now,false,async()=>{throw Error('unexpected')})).status,'LOCAL_ONLY');
 assert.deepEqual(await m.read(),before);
});
test('R21P stale acknowledgment refuses write after a newer scan',async()=>{
 const m=memory(),s=await ready(m);await s.scan(now,true,async()=>complete);
 const r=await m.read();await s.scan(now,true,async()=>empty);
 assert.equal((await s.acknowledge(r.revision,r.state.queue[0].row,evidence)).status,'STALE');
 assert.equal((await m.read()).state.queue[0].phase,'review');
});
test('R21P correct proof records verified without duplicate',async()=>{
 const m=memory(),s=await ready(m);await s.scan(now,true,async()=>complete);
 const r=await m.read(),row=r.state.queue[0].row;
 assert.equal((await s.acknowledge(r.revision,row,{...evidence,sha256Verified:false})).status,'REVIEW');
 assert.equal((await s.acknowledge(r.revision,row,evidence)).status,'SAVED');
 assert.equal((await s.scan(now,true,async()=>complete)).status,'UNCHANGED');
 assert.equal((await m.read()).state.queue[0].phase,'verified');
});
test('R21P rejected CAS or failed readback never claims persistence',async()=>{
 const m=memory(),s=await ready(m);const before=await m.read();
 m.cas=async()=>false;assert.equal((await s.scan(now,true,async()=>complete)).status,'STORAGE_REVIEW');
 assert.deepEqual(await m.read(),before);
 m.cas=async()=>true;assert.equal((await s.scan(now,true,async()=>complete)).status,'STORAGE_REVIEW');
});
test('R21P malformed state fails closed',async()=>{
 const m=memory(),s=await ready(m);m.set(r=>({...r,state:{...r.state,queue:[{bogus:true}]}}));let calls=0;
 assert.equal((await s.scan(now,true,()=>{calls++})).status,'STORAGE_REVIEW');assert.equal(calls,0);
});
test('R21P concurrent simulations serialize read and commit',async()=>{
 const m=memory(),s=await ready(m);let active=0,peak=0;
 const send=async()=>{active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,5));active--;return complete};
 const a=await Promise.all([s.scan(now,true,send),syncStore(m).scan(now,true,send)]);
 assert.equal(peak,1);assert.deepEqual(a.map(x=>x.status).sort(),['SAVED','UNCHANGED']);
});
