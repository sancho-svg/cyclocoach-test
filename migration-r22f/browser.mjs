import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
const origin='https://sancho-svg.github.io',prefix='/cyclocoach-test/migration-r22f/';
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:360,height:740},serviceWorkers:'block'});let unexpected=0;
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url()),f=u.pathname.slice(prefix.length);
  if(u.origin!==origin||!u.pathname.startsWith(prefix)||u.search||!['seed.html','index.html','ui.mjs','inventory.mjs'].includes(f)){unexpected++;return r.abort()}
  const body=f==='seed.html'?'<html><title>Fixture</title></html>':await readFile(new URL('./'+f,import.meta.url));
  await r.fulfill({status:200,body,contentType:f.endsWith('.html')?'text/html':'text/javascript'});
 });
 const p=await ctx.newPage();await p.goto(origin+prefix+'seed.html');
 await p.evaluate(async()=>{
  for(const name of ['CycloCoach','CycloCoachRoutes','unknown-private-name','cyclocoach-r15f-fixture-fake','cyclocoach-map-r19g-fake']){
   await new Promise((ok,no)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('private').put('private-example','secret');r.onsuccess=()=>{r.result.close();ok()};r.onerror=no});
  }
  localStorage.setItem('private-key','private-value');sessionStorage.setItem('private-key','private-value');await caches.open('private-cache');
 });
 await p.addInitScript(()=>{
  window.forbidden=0;
  const blocked=()=>{window.forbidden++;throw Error('forbidden API')};
  for(const [obj,methods] of [[IDBFactory.prototype,['open','deleteDatabase']],[Storage.prototype,['getItem','setItem','removeItem','clear','key']],[CacheStorage.prototype,['open','delete','match']]])for(const m of methods)Object.defineProperty(obj,m,{value:blocked,configurable:true});
 });
 await p.goto(origin+prefix+'index.html');
 const expected='R22F · DB-1100000000000 · MAP-1 · FIX-1 · AUTRES-1 · LS-1 · SS-1 · CACHE-1';
 await p.getByText(expected,{exact:true}).waitFor();assert.equal(await p.evaluate(()=>window.forbidden),0);
 assert.equal(await p.evaluate(async()=>(await indexedDB.databases()).length),5);assert.equal(unexpected,0);
 assert.ok(!(await p.locator('body').textContent()).includes('private-example'));
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.reload();await p.getByText(expected,{exact:true}).waitFor();assert.equal(await p.evaluate(()=>window.forbidden),0);
 console.log('RESULT-UI R22F metadata only; no database open, values read, cache open, write or external requests OK');
}finally{await browser.close()}
