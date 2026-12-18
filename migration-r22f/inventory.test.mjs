import test from 'node:test';
import assert from 'node:assert/strict';
import {KNOWN,classify,inspectMetadata,line} from './inventory.mjs';
const db=(name,version=1)=>({name,version});
test('R22F exact classification, dynamic names not exposed',()=>{const r=classify([db(KNOWN[0][0]),db(KNOWN[12][0]),db('cyclocoach-map-r19g-example'),db('cyclocoach-r15f-fixture-secret'),db('private-unknown-secret')]);assert.equal(r.present.map(Number).join(''),'1000000000001');assert.equal(r.maps,1);assert.equal(r.fixtureLike,1);assert.equal(r.other,1);assert.ok(!line(r).includes('secret'))});
test('R22F rejects malformed metadata rather than inferring absence',()=>{for(const r of [[db('a',0)],[db('a'),db('a')],[{}],null])assert.throws(()=>classify(r))});
test('R22F no read fallback or writes',async()=>{const env={indexedDB:{databases:async()=>[db('CycloCoach')],open:()=>assert.fail('open')},localStorage:{length:2,getItem:()=>assert.fail('getItem')},sessionStorage:{get length(){throw Error('blocked')}},caches:{keys:async()=>['private-cache'],open:()=>assert.fail('cache open')}};const r=await inspectMetadata(env);assert.equal(r.status,'OK');assert.equal(r.local,2);assert.equal(r.session,null);assert.equal(r.caches,1);assert.equal((await inspectMetadata({indexedDB:{open:()=>assert.fail('open')}})).status,'UNSUPPORTED');assert.ok(line(r).includes('SS-X'));assert.ok(!line(r).includes('private'))});
