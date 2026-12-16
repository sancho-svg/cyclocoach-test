import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname;if(p==='/banc-r16h-selection-fit/index.html'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(await readFile(resolve(root,'.'+p)));return}if(p==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Fixture R16H</title>');return}if(!/^\/banc-[a-zA-Z0-9-]+\/[a-zA-Z0-9_-]+\.mjs$/.test(p)&&!/^\/banc-r4p18\/historique\/[a-zA-Z0-9_-]+\.mjs$/.test(p)&&!/^\/h5d810\/[a-zA-Z0-9_-]+\.mjs$/.test(p))throw Error();res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(await readFile(resolve(root,'.'+p)))}catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;
try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({acceptDownloads:true}),ui=await ctx.newPage(),errors=[];
 ui.on('pageerror',e=>errors.push(String(e.message)));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  await ui.goto(origin+'/');
  await ui.evaluate(async()=>{const {seedBrowserFixture}=await import('/banc-r16g-preuves-fit/tests.mjs');await seedBrowserFixture()});
  await ui.goto(origin+'/banc-r16h-selection-fit/index.html');
  await ui.waitForFunction(()=>document.querySelector('#module').textContent==='R16H-P1 prêt.');
  assert.equal(await ui.locator('#read').isDisabled(),true);
  await ctx.setOffline(true);
  await ui.waitForFunction(()=>!document.querySelector('#read').disabled);
  await ui.locator('#read').click();
  await ui.waitForFunction(()=>document.querySelectorAll('#activity option').length===3);
  assert.match(await ui.locator('#inventory').textContent(),/2 activité/);
  assert.equal(await ui.locator('#verify').isDisabled(),true);
  await ui.locator('#activity').selectOption({index:1});
  await ui.locator('#verify').click();
  await ui.waitForFunction(()=>document.querySelector('#phase').textContent.includes('Qualification technique terminée'));
  assert.match(await ui.locator('#result').textContent(),/Intégrité du FIT : vérifiée/);
  assert.match(await ui.locator('#result').textContent(),/Protocole FTP : non vérifié/);
  assert.match(await ui.locator('#result').textContent(),/Aucune FTP calculée/);
  const d=ui.waitForEvent('download');await ui.locator('#export').click();const dl=await d;
  assert.equal(dl.suggestedFilename(),'diagnostic-R16H-preuves-fit.json');
  const j=JSON.parse(await readFile(await dl.path(),'utf8'));
  assert.equal(j.status,'candidate-verified');assert.equal(j.activities,2);assert.equal(j.selected,1);assert.equal(j.integrityVerified,true);assert.equal(j.localHistoryRead,true);assert.equal(j.networkAtEnd,false);assert.equal(j.assessmentEligible,false);assert.equal(j.protocolVerified,false);assert.equal(j.privateValuesExported,false);
  assert.equal(Object.keys(j).some(k=>['id','date','inventory','candidates','counts','ftpWatts','catalogSource'].includes(k)),false);
  assert.equal(/[a-f0-9]{64}/.test(JSON.stringify(j)),false);
  // Re-read inventory and confirm it is unchanged.
  const before=await ui.locator('#activity option').allTextContents();
  await ui.locator('#read').click();
  await ui.waitForFunction(()=>document.querySelectorAll('#activity option').length===3);
  assert.deepEqual(await ui.locator('#activity option').allTextContents(),before);
  await ctx.setOffline(false);
  await ui.waitForFunction(()=>document.querySelector('#read').disabled);
  assert.equal(await ui.locator('#verify').isDisabled(),true);assert.equal(errors.length,0);
  console.log('R16H-P1 : 7 groupes de contrôles interface réussis (réseau, inventaire, choix explicite, qualification, diagnostic, relecture, retour réseau)');
 }finally{await ctx.close()}
 const empty=await browser.newContext({acceptDownloads:true});
 try{
  const p=await empty.newPage();await p.goto(origin+'/banc-r16h-selection-fit/index.html');
  await p.waitForFunction(()=>document.querySelector('#module').textContent==='R16H-P1 prêt.');
  await empty.setOffline(true);await p.waitForFunction(()=>!document.querySelector('#read').disabled);
  await p.locator('#read').click();await p.waitForFunction(()=>document.querySelector('#phase').textContent.includes('Lecture non aboutie'));
  assert.equal(await p.locator('#verify').isDisabled(),true);assert.equal((await p.evaluate(()=>indexedDB.databases())).length,0);
  console.log('R16H-P1 : 1 contrôle supplémentaire de refus sans historique réussi');
 }finally{await empty.close()}
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
