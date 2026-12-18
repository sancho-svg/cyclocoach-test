import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,evidenceMatch,sizeBand,line} from './audit.mjs';
const a='a'.repeat(64),b='b'.repeat(64),d='d'.repeat(64),k=(t=100)=>JSON.stringify([t,10000,10000,200,2,7,'road']);
const row=(t=100,proof=d)=>({reviewKey:k(t),key:k(t),kind:'road',records:10,evidence:proof});
test('R22P alternate, overlap, new interval, invalid and duplicate candidate intervals',()=>{
 const acts=[{primary:{id:a},alternate:{id:b},reviewKey:k()}],refs=new Map([[a,row()],[b,row(100,'f'.repeat(64))]]);
 const r=classify([{description:row()},{description:row(100,'c'.repeat(64))},{description:row(200)},{description:null},{description:row(300)},{description:row(305)}],acts,refs);
 assert.deepEqual(r,{alternate:1,overlap:3,new:1,unqualified:1});assert.equal(evidenceMatch(row(),row(100,'c'.repeat(64))),false);
 assert.equal(sizeBand(64*1024**2),'3');assert.ok(line({...r,exact:3,fit:'1',meta:'2'}).includes('NOUV-1'));
});
