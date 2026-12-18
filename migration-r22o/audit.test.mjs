import test from 'node:test';
import assert from 'node:assert/strict';
import {coverage,sizeBand,diffSettings,line} from './audit.mjs';
test('R22O exact coverage and settings differ without exposing values',()=>{
 const a='a'.repeat(64),b='b'.repeat(64);assert.equal(coverage([a,b],new Set([a])),1);assert.throws(()=>coverage([a,a],new Set([a])));
 assert.equal(diffSettings([{id:'a',value:{b:1,c:2}}],[{id:'a',value:{c:2,b:1}}]),0);assert.equal(diffSettings([{id:'a',value:'secret'}],[{id:'a',value:'other'}]),1);
 assert.equal(sizeBand(8*1024**2), '1');assert.equal(sizeBand(8*1024**2+1),'2');assert.equal(sizeBand(65_000_000),'3');
 assert.equal(line({candidate:'C',settings:1,external:'C',gpx:'1',voice:'3',legacy:'VVV',field:'11111',traces:'CVI'}),'R22O · CAND-C-1 · EXT-C · GPX-1 · VOIX-3 · LS-VVV · TERRAIN-11111 · TRACES-CVI · NON-ACTIVE');
});
