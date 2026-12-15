import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const base=resolve(dirname(fileURLToPath(import.meta.url)),'../banc-r11d-reseau'),sw=await readFile(resolve(base,'sw.js'),'utf8'),m=sw.match(/paths=(\[[^\n]*?\]),hashes=(\[[^\n]*?\]);/),paths=JSON.parse(m[1]),hashes=JSON.parse(m[2]);
assert.equal(paths.length,8);for(let i=0;i<paths.length;i++)assert.equal(createHash('sha256').update(await readFile(resolve(base,paths[i]))).digest('hex'),hashes[i]);
const root=resolve(base,'..'),allowed=new Set([...paths,'sw.js'].map(x=>resolve(base,x)));
const server=createServer(async(req,res)=>{try{let p=new URL(req.url,'http://127.0.0.1').pathname;if(p==='/banc-r11d-reseau/')p+='index.html';const f=resolve(root,'.'+p);if(!allowed.has(f))throw Error('Path');const b=await readFile(f);res.writeHead(200,{'Content-Type':extname(f)==='.html'?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'});res.end(b)}catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
let browser;try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({acceptDownloads:true}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e.message)));let calls=0,fail=false;
 await ctx.route('https://www.ebi.ac.uk/europepmc/webservices/rest/search?**',async r=>{calls++;assert.ok(r.request().url().includes('pageSize=20'));assert.equal(r.request().headers().cookie,undefined);await r.fulfill({status:fail?503:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({hitCount:1,resultList:{result:[{source:'MED',id:'28095074',title:'Synthetic fixture only',pubYear:'2017'}]}})})});
 const url='http://127.0.0.1:'+server.address().port+'/banc-r11d-reseau/';
 await p.goto(url);await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await p.reload();
 await p.waitForFunction(()=>document.querySelector('#cache').textContent.includes('8/8 ressources vérifiées. Banc prêt.'));
 await ctx.setOffline(true);await p.waitForFunction(()=>document.querySelector('#tests').textContent.includes('56/56 contrôles réussis.')&&!document.querySelector('#export').disabled,{},{timeout:120000});
 assert.equal(calls,0);await ctx.setOffline(false);assert.equal(await p.locator('#search').isDisabled(),true);
 await p.locator('#consent').check();await p.locator('#search').click();await p.waitForFunction(()=>document.querySelector('#results').textContent.includes('Synthetic fixture only')&&!document.querySelector('#save').disabled);assert.equal(calls,1);assert.equal(await p.locator('#consent').isChecked(),false);
 await p.locator('#save').click();await p.waitForFunction(()=>document.querySelector('#saved').textContent.includes('Synthetic fixture only')&&!document.querySelector('#topic').disabled);
 fail=true;await p.locator('#consent').check();await p.locator('#search').click();await p.waitForFunction(()=>document.querySelector('#searchStatus').textContent.includes('Recherche non confirmée')&&!document.querySelector('#topic').disabled);assert.equal(calls,2);assert.ok((await p.locator('#saved').textContent()).includes('Synthetic fixture only'));
 await ctx.setOffline(true);await p.locator('#read').click();await p.waitForFunction(()=>document.querySelector('#phase').textContent.includes('Lecture hors connexion terminée'));
 const d=p.waitForEvent('download');await p.locator('#export').click();const report=JSON.parse(await readFile(await (await d).path(),'utf8'));assert.equal(report.tests.passed,56);assert.equal(report.cache.passed,8);assert.equal(report.saveProof.rechecked,true);assert.equal(report.offlineRead.count,1);assert.equal(report.live.success,false);assert.equal(report.live.error,'http');assert.equal(report.live.httpStatus,503);assert.equal(report.scientificReviewCompleted,false);assert.equal(report.activePrescription,false);assert.ok(!JSON.stringify(report).includes('Synthetic fixture only')&&!JSON.stringify(report).includes('28095074'));
 await p.reload();await p.waitForFunction(()=>document.querySelector('#saved').textContent.includes('Synthetic fixture only'),{},{timeout:120000});assert.equal(calls,2);assert.deepEqual(errors,[]);await ctx.close();
 console.log('R11D : 8/8 ressources, 56/56 contrôles, recherche simulée avec consentement, sauvegarde, erreur HTTP sans perte, relecture et réouverture hors ligne, diagnostic sans références conformes.');
 // Separate live probe: no intercepted requests, no user information or saved publications.
 const live=await browser.newContext(),lp=await live.newPage();
 try{
  await lp.goto(url);
  const x=await lp.evaluate(async()=>{const {discoverDetailed,failureInfo}=await import('./transport.mjs');try{const r=await discoverDetailed({topic:'cadence',consent:true,online:true,year:new Date().getUTCFullYear()});return {success:true,transport:r.transport,returned:r.page.records.length,hitCount:r.page.hitCount}}catch(e){return {success:false,...failureInfo(e)}}});
  console.log('R11D SONDE REELLE CHROMIUM : '+JSON.stringify(x));
 }catch(e){console.log('R11D SONDE REELLE CHROMIUM : indisponible')}finally{await live.close()}
 // HTTP probe from CI runner, not proof of CORS on Android.
 try{
  const {queryFor}=await import('../banc-r11a-recherche/research.mjs');
  const r=await fetch(queryFor('cadence'),{redirect:'manual',signal:AbortSignal.timeout(25000),headers:{Accept:'application/json',Origin:'https://sancho-svg.github.io'}});
  const cors=r.headers.get('access-control-allow-origin');
  console.log('R11D SONDE HTTP : '+JSON.stringify({status:r.status,json:/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')??''),corsPermitted:cors==='*'||cors==='https://sancho-svg.github.io',redirect:r.status>=300&&r.status<400}));
  await r.body?.cancel();
 }catch{console.log('R11D SONDE HTTP : réseau indisponible depuis CI')}
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
