import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),base=resolve(root,'banc-r12b-gpx'),sw=await readFile(resolve(base,'sw.js'),'utf8'),m=sw.match(/paths=(\[[^\n]*?\]),hashes=(\[[^\n]*?\]);/),paths=JSON.parse(m[1]),hashes=JSON.parse(m[2]);
assert.equal(paths.length,7);for(let i=0;i<paths.length;i++)assert.equal(createHash('sha256').update(await readFile(resolve(base,paths[i]))).digest('hex'),hashes[i]);
const allowed=new Set([...paths,'sw.js'].map(x=>resolve(base,x))),server=createServer(async(req,res)=>{try{let p=new URL(req.url,'http://127.0.0.1').pathname;if(p==='/banc-r12b-gpx/')p+='index.html';const f=resolve(root,'.'+p);if(!allowed.has(f))throw Error('Path');const b=await readFile(f);res.writeHead(200,{'Content-Type':extname(f)==='.html'?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'});res.end(b)}catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
let browser;try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({acceptDownloads:true}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e.message)));
 const url='http://127.0.0.1:'+server.address().port+'/banc-r12b-gpx/';
 await p.goto(url);await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await p.reload();
 await p.waitForFunction(()=>document.querySelector('#cache').textContent.includes('7/7 ressources vérifiées. Banc prêt.'));
 await ctx.setOffline(true);await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('28/28 contrôles réussis.')&&!document.querySelector('#file').disabled);
 const xml='<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Secret synthetic route</name><trkseg><trkpt lat="49" lon="0.2"/><trkpt lat="49" lon="0.201"/><trkpt lat="49" lon="0.202"/></trkseg></trk></gpx>';
 await p.locator('#file').setInputFiles({name:'secret-fixture.gpx',mimeType:'application/gpx+xml',buffer:Buffer.from(xml)});
 await p.waitForFunction(()=>!document.querySelector('#replay').disabled);
 await p.locator('#replay').click();await p.waitForFunction(()=>document.querySelector('#result').textContent.includes('positions fictives.')&&!document.querySelector('#export').disabled);
 const exportReport=async()=>{const d=p.waitForEvent('download');await p.locator('#export').click();return JSON.parse(await readFile(await(await d).path(),'utf8'))};
 const report=await exportReport();assert.equal(report.tests.passed,28);assert.equal(report.cache.passed,7);assert.equal(report.traceStatus,'replay-complete');assert.ok(report.replay.matched>0);assert.equal(report.replay.gpsAccuracyValidated,false);assert.equal(report.originalFileModified,false);assert.equal(report.replay.routeGuidanceActive,false);assert.ok(!JSON.stringify(report).includes('Secret synthetic route')&&!JSON.stringify(report).includes('secret-fixture.gpx')&&!JSON.stringify(report).includes('0.201'));
 const bad=xml.replace('</trkseg>','</trkseg><trkseg><trkpt lat="49" lon="0.203"/><trkpt lat="49" lon="0.204"/></trkseg>');
 await p.locator('#file').setInputFiles({name:'multi.gpx',mimeType:'application/gpx+xml',buffer:Buffer.from(bad)});await p.waitForFunction(()=>!document.querySelector('#replay').disabled);await p.locator('#replay').click();await p.waitForFunction(()=>document.querySelector('#result').textContent.includes('Trace non admissible')&&!document.querySelector('#export').disabled);assert.equal((await exportReport()).traceStatus,'replay-refused');
 await ctx.setOffline(false);await p.waitForFunction(()=>navigator.onLine);assert.equal((await exportReport()).networkAtEnd,false);
 await ctx.setOffline(true);await p.reload();await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('28/28 contrôles réussis.'),undefined,{timeout:120000});assert.deepEqual(errors,[]);await ctx.close();
 console.log('R12B : 7/7 ressources, 28/28 contrôles, GPX XML local, replay géométrique, refus multisegment, confidentialité et réouverture hors ligne conformes.');
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
