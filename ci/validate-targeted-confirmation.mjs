import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname;if(p==='/banc-r15x-confirmation-ciblee/index.html'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(await readFile(resolve(root,'.'+p)));return}if(p==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Fixture R15X</title>');return}if(!/^\/banc-[a-zA-Z0-9-]+\/[a-zA-Z0-9_-]+\.mjs$/.test(p)&&!/^\/banc-r4p18\/historique\/[a-zA-Z0-9_-]+\.mjs$/.test(p)&&!/^\/h5d810\/[a-zA-Z0-9_-]+\.mjs$/.test(p))throw Error();res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(await readFile(resolve(root,'.'+p)))}catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;
try{const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);browser=await chromium.launch({headless:true});const p=await browser.newPage();await p.goto('http://127.0.0.1:'+server.address().port);const b=await p.evaluate(async()=>{const {runBrowserTests}=await import('/banc-r15x-confirmation-ciblee/tests.mjs');return runBrowserTests()});console.log(JSON.stringify(b));assert.equal(b.total,5);assert.equal(b.passed,5);
const ctx=await browser.newContext({acceptDownloads:true});const ui=await ctx.newPage();const errors=[];ui.on('pageerror',e=>errors.push(String(e.message)));
try{
 await ui.goto('http://127.0.0.1:'+server.address().port+'/banc-r15x-confirmation-ciblee/index.html');
 await ui.waitForFunction(()=>document.querySelector('#module').textContent.includes('R15X-P1 prêt'));
 assert.equal(await ui.locator('#run').isDisabled(),true);
 await ctx.setOffline(true);
 await ui.waitForFunction(()=>!document.querySelector('#run').disabled);
 await ui.locator('#run').click();
 await ui.waitForFunction(()=>!document.querySelector('#export').disabled);
 assert.match(await ui.locator('#phase').textContent(),/Lecture non aboutie/);assert.equal(await ui.locator('#save').isDisabled(),true);assert.equal(await ui.locator('#days input').count(),0);
 assert.equal((await ui.evaluate(()=>indexedDB.databases())).length,0);
 const d=ui.waitForEvent('download');await ui.locator('#export').click();const dl=await d;
 assert.equal(dl.suggestedFilename(),'diagnostic-R15X-confirmations.json');
 const j=JSON.parse(await readFile(await dl.path(),'utf8'));
 assert.equal(j.schema,'R15X-P1-diagnostic-v1');assert.equal(j.status,'read-refused');assert.equal(j.confirmationWritten,false);assert.equal(j.localHistoryRead,false);assert.equal(j.privateValuesExported,false);
 assert.equal(errors.length,0);
 console.log('R15X-P1 : interface hors connexion et refus sans données vérifiés');
}finally{await ctx.close()}
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
