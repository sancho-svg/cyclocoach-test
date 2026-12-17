import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initial,decide} from './session.mjs';
const minute=60000,day=1440*minute;
const connect={type:'CONNECT',optIn:true,isolated:true,protectedStore:true,online:true};
const open={type:'OPEN',online:true},manual={...open,type:'MANUAL'};
const grant={type:'GRANTED',eu:true,scopeVerified:true,limitedToReads:true,committed:true,accessUntil:30*day,refreshUntil:180*day,generation:1};
const rotating={...grant,type:'ROTATED',generation:2,replaced:true,accessUntil:60*day,refreshUntil:210*day};
const start=()=>decide(initial(),connect,0).state;
const ready=()=>decide(start(),grant,0).state;
const rotate=()=>decide(ready(),open,30*day).state;
test('R21I no automatic login or implied opt-in',()=>{
 for(const key of ['optIn','online','isolated','protectedStore'])assert.equal(decide(initial(),{...connect,[key]:false},0).action,'NONE');
 assert.equal(decide(initial(),open,0).action,'OFFER_CONNECTION');
 assert.equal(decide(initial(),connect,0).action,'LOGIN');
});
test('R21I reuse at opening and on demand without restarting authorization',()=>{
 let s=ready();
 for(let i=1;i<=29;i++){
  const r=decide(s,i%2?open:manual,i*day);assert.equal(r.action,'READ');
  s=decide(r.state,{type:'DONE',generation:r.state.generation},i*day).state;
 }
 assert.equal(s.accessUntil,30*day);
});
test('R21I offline means no login and no refresh even at expiry',()=>{
 for(const s of [initial(),ready(),rotate()])assert.equal(decide(s,{...open,online:false},200*day).action,'LOCAL_ONLY');
});
test('R21I provider expiry overrides nominal dates, refresh early',()=>{
 const s=decide(start(),{...grant,accessUntil:4*minute},0).state;
 assert.equal(decide(s,open,3*minute).action,'ROTATE');
 assert.equal(decide(s,manual,3*minute-1).action,'READ');
});
test('R21I rotation once, newly committed pair reused',()=>{
 const r=rotate();assert.equal(decide(r,manual,30*day).action,'WAIT');
 const s=decide(r,rotating,30*day);assert.equal(s.action,'READY');
 assert.equal(s.state.refreshUntil,210*day);
 assert.equal(decide(s.state,open,32*day).action,'READ');
});
test('R21I expiry or rejection never loops into authorization',()=>{
 assert.equal(decide(ready(),open,180*day).action,'OFFER_CONNECTION');
 const r=decide(rotate(),{type:'INVALID_GRANT',generation:2},30*day);
 assert.equal(decide(r.state,open,31*day).action,'OFFER_CONNECTION');
});
test('R21I ambiguous rotation and failed storage cannot reuse an old grant',()=>{
 for(const e of [{...rotating,committed:false},{...rotating,replaced:false},{type:'INTERRUPTED',generation:2}]){
  const r=decide(rotate(),e,30*day);assert.equal(r.action,'REVIEW');
  assert.equal(decide(r.state,manual,31*day).action,'REVIEW');
 }
});
test('R21I disconnect during rotation rejects late events',()=>{
 const r=decide(rotate(),{type:'DISCONNECT'},30*day);
 assert.equal(r.action,'STOP_AND_REVOKE');
 assert.equal(decide(r.state,rotating,30*day).action,'IGNORE_STALE');
 assert.deepEqual([r.state.phase,r.state.accessUntil,r.state.refreshUntil],['off',0,0]);
});
test('R21I refused authorization leaves manual FIT available',()=>{
 const r=decide(start(),{type:'CANCELLED',generation:1},0);
 assert.equal(r.action,'LOCAL_ONLY');assert.equal(r.state.phase,'off');
});
test('R21I unknown rights, location or missing expiry fail closed',()=>{
 for(const field of ['eu','scopeVerified','limitedToReads','refreshUntil','accessUntil'])
  assert.equal(decide(start(),{...grant,[field]:null},0).action,'REVIEW');
});
test('R21I ignores duplicate opening, read interruption allows local recovery',()=>{
 const r=decide(ready(),open,day);
 assert.equal(decide(r.state,manual,day).action,'WAIT');
 const s=decide(r.state,{type:'INTERRUPTED',generation:2},day);
 assert.equal(s.action,'LOCAL_ONLY');assert.equal(decide(s.state,manual,day).action,'READ');
 assert.equal(decide(r.state,{type:'DENIED',generation:2},day).action,'OFFER_CONNECTION');
});
test('R21I clock reversal stops use, no raw input copied into decisions',()=>{
 const r=decide(start(),{...grant,privateField:'fixture-only'},minute);
 assert.equal(JSON.stringify(r).includes('fixture-only'),false);
 assert.equal(decide(r.state,open,0).action,'CHECK_CLOCK');
});
