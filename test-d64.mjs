import assert from 'node:assert/strict';
import {prepareRestore} from './d64-restore.mjs';
import {encodeLinkBackup,realKey,demoKey} from './d63-backup.mjs';
import {demoRows} from './d57-pair-links.mjs';
const rows=demoRows(),l={a:'demo-0',b:'demo-1',reason:'Test',created:'2026-01-01T12:00:00Z'},settings=[{id:realKey,value:[l]},{id:demoKey,value:[l]}],b=encodeLinkBackup(rows,settings);let n=0;
function test(name,fn){fn();console.log('OK',++n,name)}
test('aller retour',()=>assert.deepEqual(prepareRestore(b,rows,settings),[l]));
test('vide',()=>assert.deepEqual(prepareRestore(encodeLinkBackup(rows,[]),rows,settings),[]));
for(const [name,patch] of [['version',{version:2}],['format',{format:'x'}],['date',{created:'x'}],['orphelin',{links:[{...l,b:'x'}]}],['conflit',{links:[l,{...l,b:'demo-2'}]}],['raison',{links:[{...l,reason:''}]}],['type',{links:{}}]])test(name,()=>assert.throws(()=>prepareRestore(JSON.stringify({...JSON.parse(b),...patch}),rows,settings)));
test('JSON cassé',()=>assert.throws(()=>prepareRestore('{',rows,settings)));
test('classification effective',()=>assert.throws(()=>prepareRestore(b,rows,[{id:'h5c-classifications',value:{'demo-0':{type:'road'}}}])));
test('sources intactes',()=>{const before=JSON.stringify([rows,settings]);prepareRestore(b,rows,settings);assert.equal(JSON.stringify([rows,settings]),before)});
