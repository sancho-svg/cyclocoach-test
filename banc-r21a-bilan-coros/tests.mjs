import test from 'node:test';
import assert from 'node:assert/strict';
import {energy,inventory,totals,postRide,comparison} from './bilan.mjs';
import {inspectFit} from './fit-energy.mjs';
import {example} from './fixture.mjs';
const a=await inspectFit(example()),b=await inspectFit(example({created:900000091}));
const summary={signature:a.signature,id:'test',scope:'activity',unit:'kcal',kcal:360};
test('timer not elapsed, no double count',()=>{
 assert.equal(energy(a,summary).perHour,720);assert.equal(energy(a,summary).kcal,360);
});
test('FIT absent value and valid summary',()=>assert.equal(energy({...a,kcal:null},summary).source,'COROS'));
test('missing calories',async()=>assert.equal(energy(await inspectFit(example({cal:65535}))).kcal,null));
test('invalid timer leaves total',()=>{for(const t of [0,null,NaN,-1,3000000]){
 const r=energy({...a,timer:t});assert.equal(r.kcal,360);assert.equal(r.perHour,null);
}});
test('reject invalid units or unlinked totals',()=>{
 for(const delta of [{unit:'kJ'},{scope:'day'},{signature:'other'}])
  assert.equal(energy(a,{...summary,...delta}).status,'unlinked');
});
test('conflicting estimates stay visible',()=>assert.deepEqual(energy(a,{...summary,kcal:375}).sources,{fit:360,coros:375}));
test('invalid energy never a zero',()=>{for(const v of [0,-5,Infinity,'17'])assert.equal(energy({...a,kcal:v}).kcal,null)});
test('metadata re-export and exact duplicate, either order',()=>{
 assert.notEqual(a.raw,b.raw);assert.equal(a.signature,b.signature);
 for(const rows of [[a,b,a],[b,a]]){
  const r=inventory(rows,[summary,summary]);assert.equal(r.length,1);assert.equal(r[0].originals.length,2);
  assert.equal(totals(r).road.kcal,360);
 }
});
test('overlapping different readings are not merged',async()=>{
 const c=await inspectFit(example({hr:126}));const r=inventory([a,c]);
 assert.equal(r.length,2);assert.equal(totals(r).road.blocked,2);assert.equal(totals(r).road.kcal,null);
});
test('corrupt CRC or truncation rejected',async()=>{
 const buf=example();new Uint8Array(buf)[32]^=1;await assert.rejects(inspectFit(buf));await assert.rejects(inspectFit(buf.slice(0,-2)));
});
test('unknown discipline rejected',async()=>await assert.rejects(inspectFit(example({sub:0}))));
test('weighted rate on identical coverage',async()=>{
 const rows=await Promise.all([example({cal:100,timer:900000}),example({cal:200,timer:1200000,start:900004000}),
  example({cal:45,timer:0,start:900008000}),example({cal:65535,start:900012000})].map(inspectFit));
 const t=totals(inventory(rows)).road;assert.equal(t.kcal,345);assert.equal(t.withRate,2);assert.equal(t.withKcal,3);
 assert.equal(t.perHour,300*3600000/2100000);
});
test('indoor and outdoor separate',async()=>{
 const t=totals(inventory([a,await inspectFit(example({sub:6,start:900003000}))]));
 assert.equal(t.road.activities,1);assert.equal(t.indoor.activities,1);
});
test('provider ID conflict suspended',async()=>{
 const c=await inspectFit(example({start:900009000}));
 assert.equal(totals(inventory([a,c],[summary,{...summary,signature:c.signature}])).road.blocked,2);
});
test('invalid summary never attached silently',()=>assert.throws(()=>inventory([a],[{...summary,signature:'other'}])));
test('no historical comparison without matching context or with future observations',async()=>{
 const [before,now]=inventory([a,await inspectFit(example({start:900009000}))]);
 const ok={entry:before,sameRoute:true,sameDirection:true,contextQualified:true};
 assert.equal(comparison(now,[ok,ok]).count,1);
 for(const k of ['sameRoute','sameDirection','contextQualified'])assert.equal(comparison(now,[{...ok,[k]:false}]).count,0);
 assert.equal(comparison(before,[{...ok,entry:now}]).count,0);
});
test('invalid recovery sample ignored independently',()=>{
 const samples=Array(120).fill(0);samples[59]=117;
 assert.deepEqual(postRide(138,samples),{oneMinute:21,twoMinutes:null});
});
