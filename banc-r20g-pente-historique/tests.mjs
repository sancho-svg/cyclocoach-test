import test from 'node:test';
import assert from 'node:assert/strict';
import {inverse} from '../banc-r20e-axes-routiers/lambert93.mjs';
import {PastGrade,referenceWindows} from './history.mjs';
const ride=(start,grade=5,shift=0)=>Array.from({length:101},(_,i)=>({...inverse(700000+5*i,6600000+shift),distance:i*5,time:start+i,alt:100+grade*i*.05,accuracy:3}));
const cur=ride(5000),past=()=>[ride(1000),ride(3000)],make=(h=past())=>new PastGrade(h,5000);
function run(g,rows=cur){return rows.map(p=>g.observe(p,p.time));}
function at(g,i){return g.observe(cur[i],cur[i].time)}
test('signed grades and no activation on repeated slopes',()=>{
 for(const z of [-5,0,5]){
 const out=run(make([ride(1000,z),ride(3000,z)]))[50];
 assert.equal(out.reason,'historical-candidate');assert.equal(out.grade40,z);assert.equal(out.grade100,z);
 for(const k of ['voiceAllowed','qualified','navigationAuthorized','productionApproved'])assert.equal(out[k],false);assert.equal(out.target,null);
 }
});
test('does not access live altitude or future fixes',()=>{
 const rows=cur.slice(0,51).map(p=>({...p,get alt(){throw Error('leak')}}));
 assert.deepEqual(run(make(),rows),run(make()).slice(0,51));
 assert.deepEqual(run(make(),cur.map(p=>({...p,alt:null}))),run(make()));
});
test('history rejects future, duplicate, overlapping and invalid timestamps',()=>{
 for(const h of [[ride(1)],[ride(1),ride(1)],[ride(100),ride(150)],[ride(4900),ride(1000)],[ride(1000),ride(5100)],[ride(1000),ride(1500).reverse()]])assert.throws(()=>make(h));
});
test('minimum prefix and three sequential matches; stale readings expire',()=>{
 const g=make();for(let i=0;i<12;i++)assert.equal(at(g,i).grade40,null);
 assert.equal(at(g,12).grade40,5);assert.equal(g.read(5017).grade40,null);assert.equal(at(g,18).grade40,null);
});
test('explicit replay mode is needed for FIT lacking horizontal accuracy',()=>{
 const g=make(),h=make();for(let i=0;i<=30;i++){const f={...cur[i],accuracy:null};assert.equal(g.observe(f,f.time).grade40,null);h.observe(f,f.time,{fitReplay:true});}
 assert.equal(h.read(5030).grade40,5);
});
test('missing position, old signal, reversed or duplicate time, bad accuracy, stop or GPS jump clear immediately',()=>{
 for(const patch of [{lat:null},{time:5030},{time:5029},{time:5033},{accuracy:9},{accuracy:0},{distance:150},{lon:4},{distance:null},{distance:300}]){
 const g=make();run(g,cur.slice(0,31));assert.equal(g.read(5030).grade40,5);assert.equal(g.observe({...cur[31],...patch},5031).grade40,null);assert.equal(at(g,32).grade40,null);
 }
 const g=make();run(g,cur.slice(0,31));assert.equal(g.observe(cur[31],5036).grade40,null);
});
test('clock reversal and no stale value after gap',()=>{
 const g=make();run(g,cur.slice(0,31));assert.equal(g.read(5029).reason,'clock');assert.equal(g.read(5030).grade40,null);
 const h=make();run(h,cur.slice(0,31));assert.equal(at(h,38).grade40,null);
});
test('direction reversal, distant parallel and unrelated ride excluded',()=>{
 const reversed=ride(1000).map((r,i)=>({...r,...inverse(700500-5*i,6600000)}));
 for(const b of [reversed,ride(1000,5,12)])assert.equal(run(make([b,ride(3000)]))[50].grade40,null);
});
test('divergent historical paths ahead reject a plausible match',()=>{
 const branch=ride(1000).map((r,i)=>({...r,...inverse(700000+5*i,6600000+Math.max(0,i-50)*2)}));
 assert.equal(run(make([branch,ride(3000)]))[50].reason,'divergent-paths');
});
test('repeated traversal of same road in one reference is ambiguous',()=>{
 const loop=[...ride(1000),...ride(1200).map(p=>({...p,distance:p.distance+600}))];
 assert.equal(run(make([loop,ride(3000)]))[50].reason,'loop');
});
test('conflicting elevation, thresholds, missing height and gaps suppress candidates',()=>{
 const h=ride(1000);h[50].alt=null;
 const gap=ride(1000);gap[50].distance=gap[49].distance;
 for(const b of [ride(1000,9),ride(1000,4.4),h,gap])assert.equal(run(make([b,ride(3000)]))[50].grade40,null);
});
test('same class on different altitude datums does not transfer an absolute height',()=>{
 const h=ride(1000).map(p=>({...p,alt:p.alt+55}));assert.deepEqual(run(make([h,ride(3000)])),run(make()));
});
test('comparison windows reject edges, stops, gaps and missing altitude',()=>{
 const w=referenceWindows(cur);assert.equal(w[0],null);assert.equal(w.at(-1),null);assert.equal(w[50].grade40,5);
 for(const patch of [{alt:null},{distance:245},{time:0},{lon:null}])assert.equal(referenceWindows(cur.map((p,i)=>i===50?{...p,...patch}:p))[47],null);
});
test('no change in observation if the history order or a returned value is modified',()=>{
 const g=make();const a=run(g,cur.slice(0,51));assert.deepEqual(a,run(make(past().reverse()),cur.slice(0,51)));
 a.at(-1).grade40=20;assert.equal(g.read(5050).grade40,5);
 assert.ok(!/lat"|lon"|alt"|time"|distance"/.test(JSON.stringify(a)));
});
import {inspectEvidence} from './evidence.mjs';
const history={...run(make())[30],time:5030},road={...history,source:'cartographic-unreviewed'},trend={qualified:false,time:5029.5,spanM:200,reason:'indicative-only',value:5};
test('two matching unreviewed sources cannot create a target',()=>{
 const r=inspectEvidence({time:5030,history,road,trend});assert.equal(r.local,'concordant');assert.equal(r.trend,'trailing-only');assert.equal(r.target,null);assert.equal(r.qualified,false);assert.equal(r.productionApproved,false);
});
test('disagreement, stale, future and invented approval are never fused',()=>{
 const get=(r,t=trend)=>inspectEvidence({time:5030,history,road:r,trend:t});
 assert.equal(get({...road,grade40:8}).local,'disagreement');
 for(const patch of [{qualified:true},{grade40:NaN},{target:[91,94]},{time:5031},{time:5029},{productionApproved:true}])assert.equal(get({...road,...patch}).local,'history-only');
 for(const patch of [{time:5029},{time:5031},{value:null},{spanM:40},{qualified:true}])assert.equal(get(road,{...trend,...patch}).trend,'none');
 assert.equal(inspectEvidence({time:5030,trend}).local,'none');
});
