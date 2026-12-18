import {readFile} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {fixture} from './fixture.mjs';
const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
const old='https://sancho-svg.github.io/cyclocoach-test/',prefix=old+'migration-r22m/',root=fileURLToPath(new URL('../',import.meta.url));
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:360,height:740},serviceWorkers:'block'});let outside=0;
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());if(!u.href.startsWith(old)||u.search){outside++;return r.abort()}
  const path=u.pathname.slice('/cyclocoach-test/'.length),p=resolve(root,path);
  if(relative(root,p).startsWith('..')||!['.mjs','.js','.html'].some(x=>p.endsWith(x))){outside++;return r.abort()}
  try{const body=path==='migration-r22m/seed.html'?'<html><title>Synthetic seed</title></html>':await readFile(p);await r.fulfill({status:200,body,contentType:p.endsWith('.html')?'text/html':'text/javascript'})}catch{await r.fulfill({status:404})}
 });
 const p=await ctx.newPage(),binary=Array.from(new Uint8Array(await (await fixture()).arrayBuffer()));
 await p.goto(prefix+'seed.html');
 await p.evaluate(async binary=>{
  const {readBackup}=await import('../banc-r9n-backup/backup.mjs');const {seed,collection}=await readBackup(new Blob([new Uint8Array(binary)]));
  const {prepareSingleFIT}=await import('../banc-r9b2-fit/single.mjs'),{makeGeneration}=await import('../banc-r9f-generation/store.mjs'),{makeDelta}=await import('../banc-r9h-journal/ledger.mjs'),{sourceIdentity}=await import('../banc-r9a-contexte/context.mjs');
  const r=await prepareSingleFIT(seed,collection.files[0],'2026-12-18');if(r.status!=='candidate')throw Error(r.status);
  const c=r.refresh.candidate,g=await makeGeneration(seed,c),d=await makeDelta(seed,c,1);
  const setup=(name,fn)=>new Promise((ok,no)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>fn(r.result);r.onsuccess=()=>{r.result.close();ok()};r.onerror=no});
  await setup('cyclocoach-r8f-archives-isolated-v1',db=>db.createObjectStore('archive').put(seed,'candidate'));
  await setup('cyclocoach-r9k-independent-fits-v1',db=>{const s=db.createObjectStore('fits');collection.files.forEach((f,i)=>s.add(f,i+1));s.put(collection.head,'head')});
  await setup('cyclocoach-r9f-generation-isolated-v1',db=>db.createObjectStore('generations').put(g,'generation-1'));
  await setup('cyclocoach-r9i-history-journal-v1',db=>{const s=db.createObjectStore('journal');s.put(d,1);s.put({sequence:1,source:[...sourceIdentity(c)]},'head')});
  await setup('cyclocoach-r9o-recovery-isolated-v1',db=>db.createObjectStore('recovery').put({schema:'R9O-recovered-v1',seed,head:collection.head,files:collection.files},'candidate'));
  await setup('cyclocoach-r9p-generations-v1',db=>{const s=db.createObjectStore('snapshots');s.put(seed,'seed');collection.files.forEach((f,i)=>s.put(f,i+1));s.put({schema:'R9P-generations-v1',base:[...sourceIdentity(seed)],generations:[{sequence:1,count:collection.files.length,catalog:[...collection.catalog.source]}]},'meta')});
  await setup('private-unknown-fixture',db=>db.createObjectStore('unknown').put('private','private'));
 },binary);
 await p.goto(prefix+'audit.html');await p.getByText('R22M · GEN-CCCC · NON-ACTIVE',{exact:true}).waitFor({timeout:60000});
 assert.equal(await p.evaluate(async()=>(await indexedDB.databases()).length),7);assert.equal(outside,0);
 // A corrupted retained pointer must not be reported covered. A missing store must not be recreated.
 await p.evaluate(async()=>{
  const db=await new Promise((ok,no)=>{const r=indexedDB.open('cyclocoach-r9p-generations-v1');r.onsuccess=()=>ok(r.result);r.onerror=no});
  await new Promise((ok,no)=>{const t=db.transaction('snapshots','readwrite'),s=t.objectStore('snapshots'),r=s.get('meta');r.onsuccess=()=>{const v=r.result;v.generations[0].catalog[2]='0'.repeat(64);s.put(v,'meta')};t.oncomplete=ok;t.onabort=no});db.close();
  await new Promise((ok,no)=>{const r=indexedDB.deleteDatabase('cyclocoach-r9o-recovery-isolated-v1');r.onsuccess=ok;r.onerror=no;r.onblocked=no});
 });
 await p.reload();await p.getByText('R22M · GEN-CCER · NON-ACTIVE',{exact:true}).waitFor({timeout:60000});
 assert.equal(await p.evaluate(async()=>(await indexedDB.databases()).length),6);assert.equal(outside,0);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('RESULT-UI R22M four verified generations covered, missing not recreated, corruption refused, unrelated store preserved, no external requests OK');
}finally{await browser.close()}
