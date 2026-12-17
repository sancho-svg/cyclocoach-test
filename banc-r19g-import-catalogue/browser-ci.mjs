import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,'..');
const server=createServer(async(req,res)=>{
 try{const u=new URL(req.url,'http://localhost'),path=resolve(root,'.'+u.pathname);if(!path.startsWith(root+sep)||!['.mjs','.html'].includes(extname(path)))throw Error('invalid path');
 const data=await readFile(path);res.writeHead(200,{'Content-Type':extname(path)==='.mjs'?'text/javascript':'text/html','Cache-Control':'no-store'});res.end(data);}
 catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
 browser=await chromium.launch({headless:true});const ctx=await browser.newContext(),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e.message)));
 const url='http://127.0.0.1:'+server.address().port+'/banc-r19g-import-catalogue/';
 await p.goto(url+'browser-test.html');await p.waitForFunction(()=>document.querySelector('#result').dataset.status,{},{timeout:25000});
 const state=await p.locator('#result').getAttribute('data-status'),result=await p.locator('#result').textContent();assert.equal(state,'passed',result);const d=JSON.parse(result);assert.equal(d.total,13);assert.equal(d.passed,13);assert.equal(d.routingAuthorized,false);
 // Two actual pages in the same context: closing a page releases its Web Lock.
 const first=await ctx.newPage(),second=await ctx.newPage();await Promise.all([first.goto(url+'peer.html'),second.goto(url+'peer.html')]);
 const name='cyclocoach-map-r19g-cross-tab-'+Date.now();
 await first.evaluate(async name=>{const {openBundleCatalog}=await import('./catalog.mjs');const {fixtureBundle}=await import('./fixtures.mjs');window.cat=await openBundleCatalog(name);window.raw=await fixtureBundle();await window.cat.installBundle(window.raw);window.lease=await window.cat.acquire(['zone-a']);},name);
 const blocked=await second.evaluate(async name=>{const {openBundleCatalog}=await import('./catalog.mjs');const {fixtureBundle,a}=await import('./fixtures.mjs');window.cat=await openBundleCatalog(name);window.raw=await fixtureBundle([a()]);try{await window.cat.installBundle(window.raw);return false;}catch(e){return String(e).includes('pack-in-use');}},name);assert.equal(blocked,true);
 await first.close();
 const deadline=Date.now()+10000;let released=false;
 do{released=await second.evaluate(async()=>{try{await window.cat.installBundle(window.raw);return true;}catch(e){if(String(e).includes('pack-in-use'))return false;throw e;}});if(!released)await new Promise(r=>setTimeout(r,50));}while(!released&&Date.now()<deadline);
 assert.equal(released,true,'closing the first tab must release its lease');
 await second.evaluate(async name=>{window.cat.close();await new Promise((res,rej)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=res;r.onerror=()=>rej(r.error);r.onblocked=()=>rej(Error('blocked-cleanup'));});},name);
 await second.close();assert.deepEqual(errors,[]);console.log(JSON.stringify({...d,crossTabCrashReleasePassed:true,total:14,passed:14}));await ctx.close();
}finally{await browser?.close();await new Promise(r=>server.close(r));}
