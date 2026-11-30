import assert from 'node:assert/strict';
import {demoData,overview} from './d57-session-bench.mjs';
import {changeLinks} from './d57-pair-links.mjs';
import {encodeLinkBackup,realKey,demoKey} from './d63-backup.mjs';
import {prepareRestore} from './d64-restore.mjs';
const rows=demoData().map((r,i)=>({...r,id:'fixture-'+i})), now='2026-01-03T12:00:00Z';
const initial=structuredClone(rows), baseline=overview(rows,[],now), settings=[{id:demoKey,value:[{a:'demo-0',b:'demo-1'}]}];
let n=0;function check(a,b){assert.deepEqual(a,b);n++;}
let links=changeLinks([],rows,{a:rows[0].id,b:rows[1].id,reason:'Test',confirmed:true});
const consolidated=overview(rows,links,now), saved=encodeLinkBackup(rows,[...settings,{id:realKey,value:links}]);
check(consolidated.seances,1);check(consolidated.km,31.2);check(consolidated.minutes,75);check(consolidated.recuperation.windows[0].points,225);
for(let i=0;i<5;i++){links=changeLinks(links,rows,{...links[0],remove:true,confirmed:true});check(overview(rows,links,now),baseline);links=prepareRestore(saved,rows,settings);check(overview(rows,links,now),consolidated);}
check(rows,initial);check(JSON.parse(saved).links,links);check(settings,[{id:demoKey,value:[{a:'demo-0',b:'demo-1'}]}]);
assert.throws(()=>prepareRestore(saved,rows.slice(0,1),settings));n++;
check(overview(rows,links,now),consolidated);
console.log(`${n}/${n} assertions réussies`);
