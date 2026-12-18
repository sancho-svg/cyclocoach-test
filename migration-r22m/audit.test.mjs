import test from 'node:test';
import assert from 'node:assert/strict';
import {covered} from './audit.mjs';
const m=(...rows)=>({activities:rows.map(([id,alt])=>({primary:{id},alternate:alt?{id:alt}:null}))});
test('R22M exact FIT coverage ignores order but not original alternatives',()=>{
 assert.equal(covered(m(['a','b'],['c']),m(['c'],['a','b'],['d'])),true);
 assert.equal(covered(m(['a','b']),m(['a'],['c'])),false);
 assert.equal(covered(m(['a']),m(['b'])),false);
});
