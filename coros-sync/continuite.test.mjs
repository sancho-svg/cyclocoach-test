import {test} from 'node:test';
import assert from 'node:assert/strict';
import {example} from './indoor-fixture.mjs';
import {identity,classify,matchCollection} from './continuite/rapprochement.mjs';
import {samples} from './continuite/essai.mjs';
import {describe} from '../banc-r8c2-preuves/sources.mjs';
import {catalogManifest} from '../banc-r9j-collection/collection.mjs';
import './index-continuite.mjs';
const a=await identity(example()),now=a.start+a.elapsed;
test('R21J page demo uses two encodings, a single contribution and an inconsistency',async()=>assert.equal(await samples(),true));
test('R21J activity in progress cannot be imported',()=>{
 assert.equal(classify([],a,now-1),'unfinished');
 assert.equal(classify([],a,now),'preview');
});
test('R21J invalid CRC and bad label rejected',async()=>{
 const b=example();new Uint8Array(b)[33]^=1;
 await assert.rejects(identity(b));await assert.rejects(identity(example(),123));
});
test('R21J ID reuse, changed sport, ambiguous duplicate and overlapping intervals',async()=>{
 const x=await identity(example(),'123456789012345678');
 for(const item of [{sub:7},{hr:130},{start:900000028},{start:900010000}]){
  const y=await identity(example(item),x.provider);
  assert.equal(classify([x],y,now+20000000),'review');
 }
 assert.equal(classify([a,x],x,now),'review');
 assert.equal(classify([x],await identity(example(),'123456789012345679'),now),'review');
});
test('R21J absent distance can stay absent on indoor only',async()=>{
 const absent=await identity(example({missing:true}));
 assert.equal(absent.distanceCm,null);
 assert.equal(classify([a],absent,now),'review');
 assert.equal(classify([absent],await identity(example({created:900000061,missing:true})),now),'equivalent');
 await assert.rejects(identity(example({missing:true,sub:7})));
});
test('R21J missing evidence cannot establish equivalence',async()=>{
 const y=await identity(example({created:900000084}));
 assert.equal(classify([{...a,evidence:null}],{...y,evidence:null},now),'review');
});
test('R21J R8C2 evidence matches R9J catalogue with intact metadata, excludes altered review keys',async()=>{
 const row=await describe(new Uint8Array(example()));
 assert.equal(row.evidence,a.evidence);
 const base={schema:'R8F-private-manifest-v1',activities:[],plan:{typeCounts:{indoor:0},corosFiles:0,additionalCoros:0,plannedActivityEntries:0,originalFilesRepresented:0}};
 const catalog=catalogManifest(base,[row]);
 assert.ok(matchCollection(catalog,a));
 catalog.activities[0].reviewKey='[]';
 assert.ok(!matchCollection(catalog,a));
});
test('R21J two distinct consecutive sessions are separate even if data are similar',async()=>{
 const b=await identity(example({start:900002000}));
 assert.equal(classify([a],b,now+b.elapsed),'preview');
});
