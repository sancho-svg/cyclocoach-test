import test from 'node:test';
import assert from 'node:assert/strict';
import {pack,unpack,seal,unseal,fingerprint,json} from './container.mjs';
const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64),base={source:{base:a,proof:b,count:1},alternate:{id:c,primary:a,match:a},exact:[a]},pass='phrase fictive assez longue';
test('R22Q authenticated multichunk roundtrip, metadata private, bound ordering',async()=>{
 const p=await pack(base,[{kind:'alternate-fit',key:c,blob:new Blob([new Uint8Array(4*1024**2+800)])},{kind:'candidate-report',key:a,blob:json({id:a,report:{secret:'fictitious'}})}]);
 const sealed=await seal(p,pass),out=await unseal(sealed,pass),m=await unpack(out);assert.equal(await fingerprint(out),await fingerprint(p));assert.equal(m.entries.length,2);assert.equal(m.entries[0].blob.size,4*1024**2+800);
 await assert.rejects(unseal(sealed,'wrong password sufficiently long'),/AUTH/);
 await assert.rejects(unseal(sealed.slice(0,-1),pass),/FORMAT/);
 const n=new Uint8Array(await sealed.slice(-1).arrayBuffer());n[0]^=1;await assert.rejects(unseal(new Blob([sealed.slice(0,-1),n]),pass),/AUTH/);
});
test('R22Q duplicate entry rejected and fingerprint detects payload changes',async()=>{
 const q={kind:'voice',key:'antoine',blob:new Blob(['original'])};await assert.rejects(pack(base,[q,q]),/FORMAT/);
 const p=await pack(base,[q]),last=new Uint8Array(await p.slice(-1).arrayBuffer());last[0]^=1;await assert.rejects(unpack(new Blob([p.slice(0,-1),last])),/INTEGRITY/);
});
