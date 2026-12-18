import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
const origin='https://sancho-svg.github.io',prefix='/cyclocoach-test/migration-r22n/';
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:360,height:740},serviceWorkers:'block'});let unexpected=0;
 await ctx.route('**/*',async r=>{const u=new URL(r.request().url()),f=u.pathname.slice(prefix.length);
  if(u.origin!==origin||!u.pathname.startsWith(prefix)||u.search||!['seed.html','audit.html','ui.mjs','inventory.mjs'].includes(f)){unexpected++;return r.abort()}
  const body=f==='seed.html'?'<html><title>Fixture</title></html>':await readFile(new URL('./'+f,import.meta.url));
  await r.fulfill({status:200,body,contentType:f.endsWith('.html')?'text/html':'text/javascript'});
 });
 const p=await ctx.newPage();await p.goto(origin+prefix+'seed.html');
 await p.evaluate(async()=>{
  const setup=(name,fn)=>new Promise((ok,no)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>fn(r.result);r.onsuccess=()=>{r.result.close();ok()};r.onerror=no});
  await setup('CycloCoach-GPX-C41-parcours',db=>db.createObjectStore('gpx').put('private-fixture','id'));
  await setup('cyclocoach-antoine-p1-private',db=>db.createObjectStore('voice'));
  await setup('CycloCoach-H5-D810-CANDIDATE',db=>{db.createObjectStore('rides');db.createObjectStore('settings').put('private-fixture','id')});
  await setup('cyclocoach-terrain-guide-g5',db=>{db.createObjectStore('rides').put('private-fixture','id');db.createObjectStore('private-traces')});
  await setup('unknown-private',db=>db.createObjectStore('other').put('private-fixture','id'));
  localStorage.setItem('cyclocoach-h6g3a2-tracking-v2','private-fixture');localStorage.setItem('other-secret','private-fixture');
 });
 await p.addInitScript(()=>{
  window.forbidden=0;window.opened=[];
  const fail=()=>{window.forbidden++;throw Error('forbidden')};
  for(const [obj,methods] of [[IDBFactory.prototype,['deleteDatabase']],[IDBObjectStore.prototype,['get','getAll','getKey','getAllKeys','openCursor','openKeyCursor','put','add','delete','clear']],[Storage.prototype,['getItem','setItem','removeItem','clear']]])for(const m of methods)Object.defineProperty(obj,m,{value:fail,configurable:true});
  const original=IDBFactory.prototype.open;
  Object.defineProperty(IDBFactory.prototype,'open',{value:function(name,...rest){window.opened.push(name);if(name==='unknown-private')return fail();return original.call(this,name,...rest)},configurable:true});
 });
 await p.goto(origin+prefix+'audit.html');const expected='R22N · EXTRA-P-E-EP-A-A-A-A-AA-A-A · TERRAIN-AAAAPAAAA · TRACES-EAAAA · LS-001 · NON-ACTIVE';
 await p.getByText(expected,{exact:true}).waitFor();assert.equal(await p.evaluate(()=>window.forbidden),0);assert.equal(await p.evaluate(()=>window.opened.length),4);assert.equal(await p.evaluate(async()=>(await indexedDB.databases()).length),5);assert.equal(unexpected,0);
 assert.ok(!(await p.locator('body').textContent()).includes('private-fixture'));assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('RESULT-UI R22N counts only, exact stores, absent not opened, unknown not opened, localStorage keys only, no read or write of values, no external requests OK');
}finally{await browser.close()}
