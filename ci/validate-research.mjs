import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const base=resolve(dirname(fileURLToPath(import.meta.url)),'../banc-r11a-recherche'),sw=await readFile(resolve(base,'sw.js'),'utf8'),m=sw.match(/paths=(\[[^\n]*?\]),hashes=(\[[^\n]*?\]);/),paths=JSON.parse(m[1]),hashes=JSON.parse(m[2]);
assert.equal(paths.length,6);for(let i=0;i<paths.length;i++)assert.equal(createHash('sha256').update(await readFile(resolve(base,paths[i]))).digest('hex'),hashes[i]);
const server=createServer(async(req,res)=>{try{let p=new URL(req.url,'http://127.0.0.1').pathname;if(p==='/banc-r11a-recherche/')p+='index.html';const f=p.split('/').at(-1);if(p!=='/banc-r11a-recherche/'+f||![...paths,'sw.js'].includes(f))throw Error('Path');res.writeHead(200,{'Content-Type':extname(f)==='.html'?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'});res.end(await readFile(resolve(base,f)))}catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
let browser;try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({acceptDownloads:true}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e.message)));let calls=0,fail=false;
 await ctx.route('https://www.ebi.ac.uk/europepmc/webservices/rest/search?**',async r=>{calls++;assert.ok(r.request().url().includes('pageSize=20'));assert.equal(r.request().headers().cookie,undefined);await r.fulfill({status:fail?503:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({hitCount:1,resultList:{result:[{source:'MED',id:'28095074',title:'Synthetic fixture only',pubYear:'2017'}]}})})});
 const url='http://127.0.0.1:'+server.address().port+'/banc-r11a-recherche/';
 await p.goto(url);await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await p.reload();
 await p.waitForFunction(()=>document.querySelector('#cache').textContent.includes('6/6 ressources vérifiées. Banc prêt.'));
 await ctx.setOffline(true);await p.waitForFunction(()=>document.querySelector('#tests').textContent.includes('43/43 contrôles réussis.')&&!document.querySelector('#export').disabled,{},{timeout:120000});
 assert.equal(calls,0);await ctx.setOffline(false);assert.equal(await p.locator('#search').isDisabled(),true);
 await p.locator('#consent').check();await p.locator('#search').click();await p.waitForFunction(()=>document.querySelector('#results').textContent.includes('Synthetic fixture only')&&!document.querySelector('#save').disabled);assert.equal(calls,1);assert.equal(await p.locator('#consent').isChecked(),false);
 await p.locator('#save').click();await p.waitForFunction(()=>document.querySelector('#saved').textContent.includes('Synthetic fixture only')&&!document.querySelector('#topic').disabled);
 fail=true;await p.locator('#consent').check();await p.locator('#search').click();await p.waitForFunction(()=>document.querySelector('#searchStatus').textContent.includes('Recherche non confirmée')&&!document.querySelector('#topic').disabled);assert.equal(calls,2);assert.ok((await p.locator('#saved').textContent()).includes('Synthetic fixture only'));
 await ctx.setOffline(true);await p.locator('#read').click();await p.waitForFunction(()=>document.querySelector('#phase').textContent.includes('Lecture hors connexion terminée'));
 const d=p.waitForEvent('download');await p.locator('#export').click();const report=JSON.parse(await readFile(await (await d).path(),'utf8'));assert.equal(report.tests.passed,43);assert.equal(report.cache.passed,6);assert.equal(report.saveProof.rechecked,true);assert.equal(report.offlineRead.count,1);assert.equal(report.live.success,false);assert.equal(report.scientificReviewCompleted,false);assert.equal(report.activePrescription,false);assert.ok(!JSON.stringify(report).includes('Synthetic fixture only')&&!JSON.stringify(report).includes('28095074'));
 await p.reload();await p.waitForFunction(()=>document.querySelector('#saved').textContent.includes('Synthetic fixture only'),{},{timeout:120000});assert.equal(calls,2);assert.deepEqual(errors,[]);await ctx.close();
 console.log('R11C : 6/6 ressources, 43/43 contrôles, recherche simulée avec consentement, sauvegarde, erreur HTTP sans perte, relecture et réouverture hors ligne, diagnostic sans références conformes.');
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
