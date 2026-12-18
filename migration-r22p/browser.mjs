import {readFile} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {fixture} from '../migration-r22m/fixture.mjs';
const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
const old='https://sancho-svg.github.io/cyclocoach-test/',prefix=old+'migration-r22p/',root=fileURLToPath(new URL('../',import.meta.url));
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:360,height:740},serviceWorkers:'block'});let outside=0;
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());if(!u.href.startsWith(old)||u.search){outside++;return r.abort()}
  const path=u.pathname.slice('/cyclocoach-test/'.length),p=resolve(root,path);
  if(relative(root,p).startsWith('..')||!['.mjs','.js','.html'].some(x=>p.endsWith(x))){outside++;return r.abort()}
  try{const body=path==='migration-r22p/seed.html'?'<html><title>Synthetic seed</title></html>':await readFile(p);await r.fulfill({status:200,body,contentType:p.endsWith('.html')?'text/html':'text/javascript'})}catch{await r.fulfill({status:404})}
 });
 const p=await ctx.newPage(),binary=Array.from(new Uint8Array(await (await fixture()).arrayBuffer()));
 await p.goto(prefix+'seed.html');
 await p.evaluate(async binary=>{
  const {readBackup}=await import('../banc-r9n-backup/backup.mjs');const {seed,collection}=await readBackup(new Blob([new Uint8Array(binary)]));
  const {hash}=await import('../banc-r8f2-stockage/storage.mjs'),{crc16}=await import('../banc-r4p18/historique/a22v3--a09--fit-bridge.mjs'),{qualifiedFixture}=await import('../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs');
  const setup=(name,fn)=>new Promise((ok,no)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>fn(r.result);r.onsuccess=()=>{r.result.close();ok()};r.onerror=no});
  await setup('cyclocoach-r8f-archives-isolated-v1',db=>db.createObjectStore('archive').put(seed,'candidate'));
  await setup('cyclocoach-r9k-independent-fits-v1',db=>{const s=db.createObjectStore('fits');collection.files.forEach((f,i)=>s.add(f,i+1));s.put(collection.head,'head')});
  const doc=JSON.parse(await seed.json.text()),r=doc.rides[0],exact=Uint8Array.from(r.fit.match(/../g),h=>parseInt(h,16)).buffer;
  const alt=await collection.files[0].arrayBuffer(),u=new Uint8Array(alt),v=new DataView(alt);v.setUint16(2,2101,true);v.setUint16(12,crc16(u.subarray(0,12)),true);v.setUint16(u.length-2,crc16(u.subarray(0,-2)),true);
  const overlap=qualifiedFixture({start:1165402800,hr:140}),fresh=qualifiedFixture({start:1165502800}),invalid=new Uint8Array(24).buffer;
  const rows=[];for(const buffer of [exact,alt,overlap,fresh,invalid])rows.push({id:await hash(buffer),buffer,report:{example:'fictitious'}});
  await setup('CycloCoach-H5-D810-CANDIDATE',db=>{const s=db.createObjectStore('rides',{keyPath:'id'});for(const r of rows)s.put(r);db.createObjectStore('settings',{keyPath:'id'}).put(doc.settings[0])});
 },binary);
 await p.goto(prefix+'audit.html');await p.getByText('R22P · EXACT-1 · ALT-1 · CHEV-1 · NOUV-1 · NONQUAL-1 · FIT-1 · META-1 · NON-ACTIVE',{exact:true}).waitFor({timeout:60000});
 assert.equal(await p.evaluate(async()=>(await indexedDB.databases()).length),3);assert.equal(outside,0);assert.ok(!(await p.locator('body').textContent()).includes('fictitious'));assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('RESULT-UI R22P exact file, distinct alternate evidence, overlapping, non-overlap and unqualified preserved in place, no writes or external requests OK');
}finally{await browser.close()}
