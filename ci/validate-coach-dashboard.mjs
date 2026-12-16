import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname;if(p==='/banc-r16r-tableau-coach/index.html'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(await readFile(resolve(root,'.'+p)));return}if(p==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Fixture R16R</title>');return}if(!/^\/banc-[a-zA-Z0-9-]+\/[a-zA-Z0-9_-]+\.mjs$/.test(p)&&!/^\/banc-r4p18\/historique\/[a-zA-Z0-9_-]+\.mjs$/.test(p)&&!/^\/h5d810\/[a-zA-Z0-9_-]+\.mjs$/.test(p))throw Error();res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(await readFile(resolve(root,'.'+p)))}catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;
try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
 browser=await chromium.launch({headless:true});
 const origin='http://127.0.0.1:'+server.address().port;
 for(const seeded of [true,false]){
 const ctx=await browser.newContext({acceptDownloads:true}),ui=await ctx.newPage(),errors=[];
 ui.on('pageerror',e=>errors.push(String(e.message)));
 try{
  await ui.goto(origin+'/');
  if(seeded)await ui.evaluate(async()=>{const {seedBrowserFixture}=await import('/banc-r16r-tableau-coach/tests.mjs');await seedBrowserFixture()});
  const before=await ui.evaluate(()=>indexedDB.databases());
  await ui.goto(origin+'/banc-r16r-tableau-coach/index.html');await ui.waitForFunction(()=>document.querySelector('#module').textContent==='R16R-P1 prêt.');
  assert.equal(await ui.locator('#read').isDisabled(),true);
  await ctx.setOffline(true);await ui.waitForFunction(()=>!document.querySelector('#read').disabled);
  await ui.locator('#read').click();await ui.waitForFunction(()=>!document.querySelector('#export').disabled);
  const phase=await ui.locator('#phase').textContent();console.log({seeded,phase});
  if(seeded){
   assert.match(phase,/Contexte local lu/);assert.equal(await ui.locator('#dashboard').isVisible(),true);
   assert.match(await ui.locator('#coverage').textContent(),/0 \/ 42/);assert.match(await ui.locator('#appointment').textContent(),/Aucune échéance inventée/);
   assert.match(await ui.locator('#missing').textContent(),/charges prévisionnelles/);
  }else{assert.match(phase,/Lecture non aboutie/);assert.equal(await ui.locator('#dashboard').isVisible(),false)}
  const d=ui.waitForEvent('download');await ui.locator('#export').click();const dl=await d;
  assert.equal(dl.suggestedFilename(),'diagnostic-R16R-tableau-de-bord.json');
  const j=JSON.parse(await readFile(await dl.path(),'utf8'));assert.equal(j.status,seeded?'read-success':'read-refused');assert.equal(j.localHistoryRead,seeded);assert.equal(j.privateValuesExported,false);assert.equal(j.activePrescription,false);assert.equal(Object.keys(j).some(k=>['date','duration','appointment','caution','rows','load'].includes(k)),false);
  assert.deepEqual((await ui.evaluate(()=>indexedDB.databases())).sort((a,b)=>a.name.localeCompare(b.name)),before.sort((a,b)=>a.name.localeCompare(b.name)));
  await ctx.setOffline(false);await ui.waitForFunction(()=>document.querySelector('#read').disabled);assert.equal(await ui.locator('#dashboard').isVisible(),false);assert.equal(errors.length,0);
 }finally{await ctx.close()}
 }
 console.log('R16R-P1 : 8 groupes de contrôles interface réussis (lecture avec et sans historique, réseau, calendrier, rendez-vous, export, absence de création, invalidation)');
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
