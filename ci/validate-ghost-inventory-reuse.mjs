import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const server=createServer(async(req,res)=>{try{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 if(p==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Fixture R18H</title>');return}
 if(!/^\/banc-[a-zA-Z0-9-]+\/(?:[a-zA-Z0-9-]+\/)*[a-zA-Z0-9_-]+\.(mjs|html)$/.test(p)&&!/^\/h5d810\/[a-zA-Z0-9_-]+\.mjs$/.test(p))throw Error();
 res.writeHead(200,{'Content-Type':extname(p)==='.html'?'text/html; charset=utf-8':'text/javascript; charset=utf-8'});
 res.end(await readFile(resolve(root,'.'+p)));
 }catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;
try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
 browser=await chromium.launch({headless:true});
 const origin='http://127.0.0.1:'+server.address().port;
 for(const seeded of [true,false]){
 const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:393,height:873}}),ui=await ctx.newPage(),errors=[];
 ui.on('pageerror',e=>errors.push(String(e.message)));
 try{
  await ui.goto(origin+'/');
  if(seeded)await ui.evaluate(async()=>{const {seedBrowserFixture}=await import('/banc-r16t-coach-comparaisons/tests.mjs');await seedBrowserFixture()});
  const before=await ui.evaluate(()=>indexedDB.databases());
  await ui.goto(origin+'/banc-r18h-fantome-inventaire-optimise/index.html');await ui.waitForFunction(()=>document.querySelector('#status').textContent==='R18H-P1 prêt.');
  assert.equal(await ui.locator('#read').isDisabled(),true);
  await ctx.setOffline(true);
  await ui.locator('#read').click();
  await ui.waitForFunction(()=>/Inventaire terminé|Lecture refusée/.test(document.querySelector('#status').textContent));
  assert.match(await ui.locator('#status').textContent(),seeded?/Inventaire terminé/:/Lecture refusée/);
  const p=ui.waitForEvent('download');await ui.locator('#export').click();const d=await p;
  const r=JSON.parse(await readFile(await d.path(),'utf8'));
  assert.equal(r.localHistoryRead,seeded);assert.equal(r.activePrescription,false);assert.equal(r.privateValuesExported,false);
  if(seeded){assert.equal(r.activities,4);assert.equal(r.pairScreen.complete,true);assert.equal(r.pairScreen.routeIdentityProven,false);assert.equal(r.pairScreen.referenceApproved,false);assert.equal(Object.hasOwn(r.pairScreen,'points'),false);assert.equal(r.originalFingerprintsRechecked,true);assert.equal(Object.values(r.pauseTiers).reduce((a,b)=>a+b,0),r.eligibleObservedReplay);assert.equal(r.networkAtEnd,false);assert.equal(r.thresholdSeconds,60);assert.equal(r.observedSectionOnly,true);assert.equal(r.referenceApproved,false);assert.equal(r.physicalAbsenceOfLongStopsProven,false);assert.equal(Object.values(r.minuteInventory).reduce((a,b)=>a+b.activities,0),r.roadActivities);assert.equal(Object.values(r.pauseEvidenceCounts).reduce((a,b)=>a+b,0),r.roadActivities)}
  if(seeded){
   assert.equal(r.fullInventories,1);assert.equal(r.reused,false);
   await ui.locator('#read').click();await ui.waitForFunction(()=>document.querySelector('#status').textContent.includes('Inventaire terminé'));
   assert.match(await ui.locator('#result').textContent(),/Inventaires complets : 1 — résultats réutilisés/);
   const p2=ui.waitForEvent('download');await ui.locator('#export').click();const d2=await p2;const r2=JSON.parse(await readFile(await d2.path(),'utf8'));assert.equal(r2.reused,true);assert.equal(r2.originalFingerprintsRechecked,true);
   const original=await ui.evaluate(async()=>{const {openDB,snapshot}=await import('/banc-r9k-storage/store.mjs');const db=await openDB();try{const s=await snapshot(db),bytes=new Uint8Array(await s.files[0].arrayBuffer());return [...bytes]}finally{db.close()}});
   const mutate=bytes=>ui.evaluate(async bytes=>{const {openDB}=await import('/banc-r9k-storage/store.mjs');const db=await openDB();try{await new Promise((ok,no)=>{const tx=db.transaction('fits','readwrite');tx.objectStore('fits').put(new Blob([new Uint8Array(bytes)]),1);tx.oncomplete=ok;tx.onabort=no})}finally{db.close()}},bytes);
   const altered=[...original];altered[0]^=1;await mutate(altered);
   await ui.locator('#read').click();await ui.waitForFunction(()=>document.querySelector('#status').textContent.includes('Lecture refusée'));
   await mutate(original);
   await ui.locator('#read').click();await ui.waitForFunction(()=>document.querySelector('#status').textContent.includes('Inventaire terminé'));assert.match(await ui.locator('#result').textContent(),/Inventaires complets : 2 — nouvelle analyse/);
   await ui.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'))});
   await ui.locator('#read').click();await ui.waitForFunction(()=>document.querySelector('#status').textContent.includes('Inventaire terminé'));assert.match(await ui.locator('#result').textContent(),/Inventaires complets : 3 — nouvelle analyse/);
  }
  assert.deepEqual(await ui.evaluate(()=>indexedDB.databases()),before);assert.equal(errors.length,0);
  assert.equal(await ui.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await ui.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))});assert.equal(await ui.locator('#export').isDisabled(),true);assert.equal(await ui.locator('#result').textContent(),'Aucun résultat conservé.');
  await ctx.setOffline(false);assert.equal(await ui.locator('#read').isDisabled(),true);
 }finally{await ctx.close()}
 }
 console.log('R18H : lecture hors réseau, inventaire agrégé, export, refus sans archive, absence de création de base et contrôle de largeur mobile réussis.');
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
