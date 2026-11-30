import assert from 'node:assert/strict';
import {backupLinks,encodeLinkBackup,realKey,demoKey} from './d63-backup.mjs';
import {demoRows} from './d57-pair-links.mjs';
const rows=demoRows(),l={a:'demo-0',b:'demo-1',reason:'Test',created:'2026-01-01T12:00:00Z'},s=value=>[{id:realKey,value}];let n=0;
function test(name,fn){fn();console.log('OK',++n,name)}
test('vide',()=>assert.deepEqual(backupLinks(rows,[]),[]));
test('lien complet',()=>assert.deepEqual(backupLinks(rows,s([l])),[l]));
test('simulation exclue',()=>assert.deepEqual(backupLinks(rows,[{id:demoKey,value:[l]}]),[]));
test('copie indépendante',()=>{const x=backupLinks(rows,s([l]));x[0].reason='x';assert.equal(l.reason,'Test')});
for(const [name,value] of [['orphelin',[{...l,b:'absent'}]],['conflit',[l,{...l,b:'demo-2'}]],['raison vide',[{...l,reason:' '}]],['date invalide',[{...l,created:'x'}]],['auto lien',[{...l,b:l.a}]],['catégories incompatibles',[{...l,a:'demo-2'}]],['format invalide',{}]])test(name,()=>assert.throws(()=>backupLinks(rows,s(value))));
test('JSON versionné',()=>{const b=JSON.parse(encodeLinkBackup(rows,[...s([l]),{id:demoKey,value:[l]}]));assert.equal(b.version,1);assert.deepEqual(b.links,[l]);assert.equal(b.rides,undefined)});
