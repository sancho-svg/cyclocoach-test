import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {runTests} from '../banc-r14s-ecran-guide/tests.mjs';
const r=runTests();console.log(JSON.stringify(r));assert.equal(r.passed,9);assert.equal(r.total,9);
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),base='/banc-r14s-ecran-guide/';
const allowed=new Set([base+'index.html',base+'app.mjs',base+'view.mjs',base+'rehearsal.mjs','/banc-r14o-protocoles-guides/tests.mjs','/banc-r14o-protocoles-guides/protocol.mjs','/banc-r14n-themes-guides/themes.mjs','/banc-r14p-execution-guidee/runner.mjs','/banc-r14q-voix-guidee/coordinator.mjs','/banc-r14r-repetition-guidee/guidance.mjs','/banc-r6-hydratation/clock.mjs','/a27-r1-antoine-p2/catalogue.mjs']);
const server=createServer(async(req,res)=>{try{let p=new URL(req.url,'http://127.0.0.1').pathname;if(p===base)p+='index.html';if(!allowed.has(p))throw Error();res.writeHead(200,{'Content-Type':extname(p)==='.html'?'text/html; charset=utf-8':'text/javascript; charset=utf-8'});res.end(await readFile(resolve(root,'.'+p)))}catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;
try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
 browser=await chromium.launch({headless:true});const p=await browser.newPage({viewport:{width:393,height:873}}),errors=[];p.on('pageerror',e=>errors.push(String(e.message)));
 await p.goto('http://127.0.0.1:'+server.address().port+base);await p.waitForFunction(()=>document.querySelector('#guidedTarget').textContent==='100–110');
 const boxes=async()=>Promise.all(['#sensor-cadence','#sensor-heart','#map'].map(id=>p.locator(id).boundingBox()));
 const stable=async(b)=>{for(const [i,x] of (await boxes()).entries()){assert.ok(x);assert.ok(Math.abs(x.x-b[i].x)<1&&Math.abs(x.y-b[i].y)<1&&Math.abs(x.width-b[i].width)<1&&Math.abs(x.height-b[i].height)<1)}assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));};
 let b=await boxes();await p.locator('#next').click();assert.equal(await p.locator('#guidedTarget').textContent(),'120–130');await stable(b);
 await p.locator('#next').click();assert.equal(await p.locator('#guidedTarget').textContent(),'—');await stable(b);
 await p.setViewportSize({width:873,height:393});b=await boxes();await p.locator('#next').click();assert.equal(await p.locator('#guidedTarget').textContent(),'120–130');await stable(b);
 await p.locator('#next').click();assert.equal(await p.locator('#guidedTarget').textContent(),'—');await stable(b);
 await p.locator('#next').click();await stable(b);await p.locator('#next').click();assert.equal(await p.locator('#guidedTarget').textContent(),'120–130');await stable(b);
 await p.locator('#next').click();assert.equal(await p.locator('#guidedTarget').textContent(),'—');await stable(b);assert.deepEqual(errors,[]);
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
