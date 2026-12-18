import test from 'node:test';
import assert from 'node:assert/strict';
import {compareCopies,metrics,series} from './verification/bilan.mjs';
import {example} from './indoor-fixture.mjs';
import {inspectFit} from '../banc-r21a-bilan-coros/fit-energy.mjs';
import './index-verification.mjs';
test('R21M same file, no invented session, energy per active hour',async()=>{
 const x=example(),f=await inspectFit(x);
 const r=await compareCopies(x,x.slice(0),f.raw);
 assert.equal(r.kcal,360);assert.equal(r.rate,720);
 assert.equal(r.distance,10);assert.equal(r.heart,null);assert.equal(r.cadence,null);
 assert.equal(r.series[0][0],123.5);
 assert.equal(r.series[1][0],null);
 assert.ok(!JSON.stringify(r).includes(f.raw));
});
test('R21M backup must match byte for byte even if technical timestamps alone changed',async()=>{
 const x=example(),a=await inspectFit(x);
 await assert.rejects(compareCopies(x,example({created:900000044}),a.raw),/COPIE/);
 await assert.rejects(compareCopies(x,x,'b'.repeat(64)),/HISTORIQUE/);
 const y=x.slice(0);new Uint8Array(y)[21]^=3;
 await assert.rejects(compareCopies(x,y,a.raw));
});
test('R21M no false zero for missing distance or missing calories',async()=>{
 const f=await inspectFit(example({missing:true}));
 const m=metrics({...f,kcal:null},{16:0,18:0});
 assert.equal(m.distance,null);assert.equal(m.rate,null);assert.equal(m.kcal,null);assert.equal(m.cadence,0);assert.equal(m.heart,null);
});
test('R21M cadence zero and missing heart rate kept separate from actual gaps',()=>{
 const make=(offset,h,c)=>({fields:{253:900000000+offset,3:h,4:c}});
 const start=1531065600000;
 const a=series([make(0,0,0),make(1,142,88),make(4,136,94)],start,4000,4);
 assert.deepEqual(a,[[null,0],[142,88],[null,null],[136,94]]);
 assert.deepEqual(series([make(1,120,88),make(0,130,94)],start,4000),[]);
});
