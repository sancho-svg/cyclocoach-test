import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const server=createServer(async(req,res)=>{try{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 if(p==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Fixture R18K</title>');return}
 if(!/^\/banc-[a-zA-Z0-9-]+\/(?:[a-zA-Z0-9-]+\/)*[a-zA-Z0-9_-]+\.(mjs|html)$/.test(p)&&!/^\/h5d810\/[a-zA-Z0-9_-]+\.mjs$/.test(p))throw Error();
 res.writeHead(200,{'Content-Type':extname(p)==='.html'?'text/html; charset=utf-8':'text/javascript; charset=utf-8'});
 res.end(await readFile(resolve(root,'.'+p)));
 }catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;
try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
 browser=await chromium.launch({headless:true});
 const origin='http://127.0.0.1:'+server.address().port;
 for(const scenario of ['eligible','ineligible','absent']){
 const seeded=scenario!=='absent',eligible=scenario==='eligible';
 const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:393,height:873}}),ui=await ctx.newPage(),errors=[];
 ui.on('pageerror',e=>errors.push(String(e.message)));
 try{
  await ui.goto(origin+'/');
  if(seeded)await ui.evaluate(async eligible=>{const {seedBrowserFixture}=await import('/banc-r18k-fantome-consultation-locale/fixture.mjs');await seedBrowserFixture({eligible})},eligible);
  const before=await ui.evaluate(()=>indexedDB.databases());
  await ui.goto(origin+'/banc-r18k-fantome-consultation-locale/index.html');await ui.waitForFunction(()=>document.querySelector('#status').textContent==='R18K-P1 prêt.');
  assert.equal(await ui.locator('#read').isDisabled(),true);
  await ctx.setOffline(true);
  await ui.locator('#read').click();
  await ui.waitForFunction(()=>/Inventaire terminé|Lecture refusée/.test(document.querySelector('#status').textContent));
  assert.match(await ui.locator('#status').textContent(),seeded?/Inventaire terminé/:/Lecture refusée/);
  if(eligible){
   assert.ok(await ui.locator('#candidate option').count()>1);
   await ui.locator('#candidate').selectOption({value:'0'});
   await ui.locator('#review').click();
   await ui.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Original retrouvé'));
   assert.equal(await ui.locator('#preview').isVisible(),true);
   assert.ok((await ui.locator('#route').getAttribute('points')).length>10);
   assert.match(await ui.locator('#details').textContent(),/Aucun parcours entier approuvé/);
  }else{assert.equal(await ui.locator('#review').isDisabled(),true)}
  const p=ui.waitForEvent('download');await ui.locator('#export').click();const d=await p;
  const r=JSON.parse(await readFile(await d.path(),'utf8'));
  assert.equal(r.localHistoryRead,seeded);assert.equal(r.activePrescription,false);assert.equal(r.privateValuesExported,false);
  if(seeded){assert.equal(r.originalRecovered,eligible);if(eligible){assert.equal(r.reviewPrepared,true);assert.equal(r.exactRecordedBoundaries,true);}else{assert.equal(Object.hasOwn(r,'reviewPrepared'),false);}assert.equal(r.activities,4);assert.equal(Object.hasOwn(r,'privateReview'),false);assert.equal(Object.hasOwn(r,'privateOriginal'),false);assert.equal(Object.hasOwn(r,'trace'),false);assert.equal(r.pairScreen.complete,true);assert.equal(r.pairScreen.routeIdentityProven,false);assert.equal(r.pairScreen.referenceApproved,false);assert.equal(Object.hasOwn(r.pairScreen,'points'),false);assert.equal(r.originalFingerprintsRechecked,true);assert.equal(Object.values(r.pauseTiers).reduce((a,b)=>a+b,0),r.eligibleObservedReplay);assert.equal(r.networkAtEnd,false);assert.equal(r.thresholdSeconds,60);assert.equal(r.observedSectionOnly,true);assert.equal(r.referenceApproved,false);assert.equal(r.physicalAbsenceOfLongStopsProven,false);assert.equal(Object.values(r.minuteInventory).reduce((a,b)=>a+b.activities,0),r.roadActivities);assert.equal(Object.values(r.pauseEvidenceCounts).reduce((a,b)=>a+b,0),r.roadActivities)}
  assert.deepEqual(await ui.evaluate(()=>indexedDB.databases()),before);assert.equal(errors.length,0);
  assert.equal(await ui.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await ui.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))});assert.equal(await ui.locator('#export').isDisabled(),true);assert.equal(await ui.locator('#result').textContent(),'Aucun résultat conservé.');assert.equal(await ui.locator('#preview').isVisible(),false);assert.equal(await ui.locator('#route').getAttribute('points'),null);assert.equal(await ui.locator('#candidate option').count(),1);
  await ctx.setOffline(false);assert.equal(await ui.locator('#read').isDisabled(),true);
 }finally{await ctx.close()}
 }
 console.log('R18K : lecture hors réseau, inventaire agrégé, export, refus sans archive, absence de création de base et contrôle de largeur mobile réussis.');
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
