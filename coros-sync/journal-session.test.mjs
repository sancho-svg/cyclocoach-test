import test from 'node:test';
import assert from 'node:assert/strict';
import {journal} from './journal-session.mjs';
const day=86400000;
function memory(){
 let value=null,tail=Promise.resolve();
 return {
  exclusive(fn){const task=tail.then(fn);tail=task.catch(()=>{});return task},
  async read(){return structuredClone(value)},
  async compareAndSet(rev,next){if((value?.revision??null)!==rev)return false;value=structuredClone(next);return true},
  tamper(fn){value=fn(value)}
 };
}
const connect={type:'CONNECT',optIn:true,isolated:true,protectedStore:true,online:true};
const open={type:'OPEN',online:true};
const grant={type:'GRANTED',generation:1,eu:true,scopeVerified:true,limitedToReads:true,committed:true,accessUntil:30*day,refreshUntil:180*day};
async function ready(m){const j=journal(m);assert.equal((await j.step(connect,0)).action,'LOGIN');assert.equal((await j.step(grant,0)).action,'READY');return j}
test('R21N intent persisted and read back before rotation exposed',async()=>{
 const m=memory(),j=await ready(m);
 const result=await j.step(open,30*day);
 assert.equal(result.action,'ROTATE');
 assert.equal((await m.read()).state.phase,'rotating');
});
test('R21N crash during rotation prevents replay and late result',async()=>{
 const m=memory(),j=await ready(m);
 const r=await j.step(open,30*day);
 const fresh=journal(m),recovered=await fresh.recover(30*day+1);
 assert.equal(recovered.action,'REVIEW');assert.equal(recovered.state.accessUntil,0);
 assert.equal((await fresh.step(open,31*day)).action,'REVIEW');
 assert.equal((await fresh.step({...grant,type:'ROTATED',generation:r.state.generation,replaced:true},31*day)).action,'IGNORE_STALE');
});
test('R21N interrupted initial grant clears eligibility rather than silently redeeming again',async()=>{
 const m=memory();await journal(m).step(connect,0);
 const fresh=journal(m);assert.equal((await fresh.recover(1)).action,'REVIEW');
 assert.equal((await fresh.step(connect,2)).action,'NONE');
});
test('R21N abandoned read permits new read but invalidates stale completion',async()=>{
 const m=memory(),j=await ready(m),r=await j.step(open,day);
 const fresh=journal(m);assert.equal((await fresh.recover(day+1)).action,'LOCAL_ONLY');
 const second=await fresh.step(open,day+2);assert.equal(second.action,'READ');
 assert.equal((await fresh.step({type:'DONE',generation:r.state.generation},day+3)).action,'IGNORE_STALE');
});
test('R21N two concurrent requests yield exactly one rotation',async()=>{
 const m=memory(),j=await ready(m);
 const results=await Promise.all([j.step(open,30*day),journal(m).step(open,30*day)]);
 assert.deepEqual(results.map(x=>x.action).sort(),['ROTATE','WAIT']);
});
test('R21N write failure prevents remote action',async()=>{
 const m=memory();m.compareAndSet=async()=>false;
 assert.deepEqual(await journal(m).step(connect,0),{action:'STORAGE_REVIEW'});
});
test('R21N unverified commit is never permission to proceed',async()=>{
 const m=memory();m.compareAndSet=async()=>true;
 assert.deepEqual(await journal(m).step(connect,0),{action:'STORAGE_REVIEW'});
});
test('R21N malformed persisted state fails closed without replacement',async()=>{
 const m=memory();await ready(m);
 m.tamper(x=>({...x,state:{...x.state,credential:'fiction'}}));
 assert.deepEqual(await journal(m).step(open,day),{action:'STORAGE_REVIEW'});
 assert.equal((await m.read()).state.credential,'fiction');
});
test('R21N offline opening makes no transition and clock rollback cannot recover',async()=>{
 const m=memory(),j=await ready(m);const before=await m.read();
 assert.equal((await j.step({...open,online:false},31*day)).action,'LOCAL_ONLY');
 assert.deepEqual(await m.read(),before);
 await j.step(open,day);assert.equal((await j.recover(day-1)).action,'CHECK_CLOCK');
});
test('R21N successful rotation survives reopening',async()=>{
 const m=memory(),j=await ready(m);const r=await j.step(open,30*day);
 const next={...grant,type:'ROTATED',generation:r.state.generation,accessUntil:60*day,refreshUntil:210*day,replaced:true};
 assert.equal((await j.step(next,30*day)).action,'READY');
 const fresh=journal(m);assert.equal((await fresh.recover(30*day+1)).action,'NONE');
 assert.equal((await fresh.step(open,31*day)).action,'READ');
});
test('R21N recovery waits for active fixture operation across tabs',async()=>{
 const m=memory(),j=await ready(m);
 let started,release;
 const entered=new Promise(r=>started=r),hold=new Promise(r=>release=r);
 const operation=j.simulateOpen(open,()=>30*day,async(action,generation)=>{
  assert.equal(action,'ROTATE');started();await hold;
  return {...grant,type:'ROTATED',generation,accessUntil:60*day,refreshUntil:210*day,replaced:true};
 });
 await entered;
 let finished=false;
 const recovery=journal(m).recover(30*day+1).then(x=>{finished=true;return x});
 await new Promise(r=>setImmediate(r));assert.equal(finished,false);
 release();assert.equal((await operation).action,'READY');assert.equal((await recovery).action,'NONE');
});
test('R21N thrown simulated refresh becomes uncertain, no automatic retry',async()=>{
 const m=memory(),j=await ready(m);
 assert.equal((await j.simulateOpen(open,()=>30*day,async()=>{throw Error('fixture')})).action,'REVIEW');
 let calls=0;
 assert.equal((await j.simulateOpen(open,()=>31*day,()=>{calls++})).action,'REVIEW');
 assert.equal(calls,0);
});
