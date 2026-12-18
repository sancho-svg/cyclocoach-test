import test from 'node:test';
import assert from 'node:assert/strict';
import {inspect,line,extras,terrain} from './inventory.mjs';
test('R22N absent stores not opened; keys only, no values',async()=>{
 const env={indexedDB:{databases:async()=>[{name:'unknown-private',version:1}],open:()=>assert.fail('open')},localStorage:{length:2,key:i=>['cyclocoach-h6d1-local-v1','private-key'][i],getItem:()=>assert.fail('value')}};
 const r=await inspect(env);assert.equal(r.extra,'A-A-AA-A-A-A-A-AA-A-A');assert.equal(r.rides,'AAAAAAAAA');assert.equal(r.traces,'AAAAA');assert.equal(r.legacy,'100');assert.ok(!line(r).includes('private'));
});
test('R22N versions and metadata change fail closed; no unknown open',async()=>{
 const env={indexedDB:{databases:async()=>[{name:extras[0][0],version:2}],open:()=>assert.fail('open')},localStorage:{length:0,key:()=>assert.fail('key')}};
 const r=await inspect(env);assert.ok(r.extra.startsWith('R-'));assert.equal(r.legacy,'000');
 let n=0;env.indexedDB.databases=async()=>n++?[]:[{name:terrain[0][0],version:2}];assert.equal((await inspect(env)).status,'CHANGED');
});
