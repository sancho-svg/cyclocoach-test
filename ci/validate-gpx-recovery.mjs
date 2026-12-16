import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {createServer} from 'node:http';import {resolve,dirname,extname} from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),base=resolve(root,'banc-r12n-recovery'),sw=await readFile(resolve(base,'sw.js'),'utf8'),m=sw.match(/paths=(\[[^\n]*?\]),hashes=(\[[^\n]*?\]);/),paths=JSON.parse(m[1]),hashes=JSON.parse(m[2]);
assert.equal(paths.length,21);for(let i=0;i<paths.length;i++)assert.equal(createHash('sha256').update(await readFile(resolve(base,paths[i]))).digest('hex'),hashes[i]);
const allowed=new Set([...paths,'sw.js'].map(x=>resolve(base,x))),server=createServer(async(req,res)=>{try{let p=new URL(req.url,'http://127.0.0.1').pathname;if(p==='/banc-r12n-recovery/')p+='index.html';const f=resolve(root,'.'+p);if(!allowed.has(f))throw Error('Path');const b=await readFile(f);res.writeHead(200,{'Content-Type':extname(f)==='.html'?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'});res.end(b)}catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;
try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({acceptDownloads:true}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e.message)));
 const url='http://127.0.0.1:'+server.address().port+'/banc-r12n-recovery/';
 await p.goto(url);await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await p.reload();
 await p.waitForFunction(()=>document.querySelector('#cache').textContent.includes('21/21 ressources vérifiées. Banc prêt.'));
 await ctx.setOffline(true);await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('73/73 contrôles réussis.')&&!document.querySelector('#file').disabled);
 const xml='<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Secret synthetic route</name><trkseg><trkpt lat="49" lon="0.2"/><trkpt lat="49" lon="0.201"/><trkpt lat="49" lon="0.202"/><trkpt lat="49" lon="0.203"/></trkseg></trk></gpx>';
 const select=async x=>{await p.locator('#file').setInputFiles({name:'secret-fixture.gpx',mimeType:'application/gpx+xml',buffer:Buffer.from(x)});await p.waitForFunction(()=>!document.querySelector('#replay').disabled)};
 const report=async()=>{const d=p.waitForEvent('download');await p.locator('#export').click();return JSON.parse(await readFile(await(await d).path(),'utf8'))};
 await select(xml);await p.locator('#replay').click();await p.waitForFunction(()=>document.querySelector('#result').textContent.includes('Replay complet échantillonné')&&!document.querySelector('#export').disabled);
 let r=await report();assert.equal(r.version,'R12N-v1');assert.equal(r.tests.passed,73);assert.equal(r.cache.passed,21);assert.equal(r.traceStatus,'replay-complete');
 for(const x of Object.values(r.replay.modes)){assert.ok(x.expectedDirection>0);assert.equal(x.oppositeDirection,0);assert.equal(x.expectedDirection+x.oppositeDirection+x.undeterminedMatched+x.unmatched,x.observations)}
 assert.equal(r.replay.directionProven,false);assert.equal(r.replay.continuityAcrossResetsProven,false);assert.equal(r.replay.coordinatesExported,false);assert.ok(!JSON.stringify(r).includes('Secret synthetic route')&&!JSON.stringify(r).includes('secret-fixture.gpx')&&!JSON.stringify(r).includes('0.201'));
 const bad=xml.replace('</trkseg>','</trkseg><trkseg><trkpt lat="49" lon="0.204"/><trkpt lat="49" lon="0.205"/></trkseg>');
 await select(bad);await p.locator('#replay').click();await p.waitForFunction(()=>document.querySelector('#result').textContent.includes('Plusieurs segments')&&!document.querySelector('#export').disabled);r=await report();assert.equal(r.traceStatus,'coverage-only');assert.equal(r.coverage.status,'multiple-segments');assert.equal(r.replay,null);
 const sparse=xml.replace('lon="0.203"','lon="0.23"');await select(sparse);await p.locator('#replay').click();await p.waitForFunction(()=>document.querySelector('#result').textContent.includes('Simulation partielle terminée')&&!document.querySelector('#export').disabled);r=await report();assert.equal(r.traceStatus,'partial-complete');assert.equal(r.coverage.status,'sparse-edges');assert.equal(r.coverage.sparseEdges,1);assert.equal(r.replay,null);assert.equal(r.partial.testedEdges,2);assert.equal(r.partial.omittedSparseEdges,1);assert.equal(r.partial.crossFragmentAmbiguityValidated,false);assert.equal(r.partial.coordinatesExported,false);assert.equal(r.partial.continuityAcrossResetsProven,false);assert.equal(r.partial.modes.forward.localReacquisitions,0);
 // Deterministic test of cancellation: replace worker constructor only in the test with a silent mock.
 await select(xml);await p.evaluate(()=>{window.realWorker=window.Worker;window.workerTerminated=0;window.Worker=class{postMessage(){} terminate(){window.workerTerminated++}}});
 await p.locator('#replay').click();await p.locator('#cancel').click();await p.waitForFunction(()=>document.querySelector('#result').textContent.includes('Calcul annulé')&&!document.querySelector('#export').disabled);assert.equal((await report()).traceStatus,'replay-cancelled');assert.equal(await p.evaluate(()=>window.workerTerminated),1);
 await p.evaluate(()=>{window.Worker=window.realWorker});
 await ctx.setOffline(false);await p.waitForFunction(()=>navigator.onLine);assert.equal((await report()).networkAtEnd,false);
 await ctx.setOffline(true);await p.reload();await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('73/73 contrôles réussis.'),undefined,{timeout:120000});assert.deepEqual(errors,[]);await ctx.close();
 console.log('R12N : 21/21 ressources, 73/73 contrôles, worker GPX intégral dans les deux sens hors connexion, annulation et refus contrôlés.');
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
