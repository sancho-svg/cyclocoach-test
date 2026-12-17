import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
const allowed=new Set(['index.html','app.mjs','transition.mjs','scenarios.mjs']);
const server=createServer(async(req,res)=>{
 const file=req.url.slice(1);
 if(!allowed.has(file)){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':file.endsWith('html')?'text/html':'text/javascript'});
 res.end(await readFile(new URL(file,import.meta.url)));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 const {chromium}=process.env.CYCLOCOACH_PLAYWRIGHT?await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href):createRequire(import.meta.url)('playwright');
 browser=await chromium.launch({headless:true,...(process.env.CYCLOCOACH_CHROMIUM?{executablePath:process.env.CYCLOCOACH_CHROMIUM,args:['--no-sandbox']}: {})});
 const ctx=await browser.newContext({viewport:{width:320,height:640}}),page=await ctx.newPage(),errors=[];
 const origin='http://127.0.0.1:'+server.address().port;
 page.on('pageerror',e=>errors.push(String(e.message)));page.on('request',req=>{if(!req.url().startsWith(origin+'/'))errors.push('external');});
 await page.clock.install({time:new Date('2026-01-01T10:00:00Z')});await page.goto(origin+'/index.html');await page.clock.pauseAt(new Date('2026-01-01T10:01:00Z'));const b=page.locator('button:enabled');
 assert.equal(await b.count(),1);
 await ctx.setOffline(true);
 await b.click();await page.clock.runFor(2700);await b.click();
 assert.equal(await b.innerText(),'Reprendre');const paused=await page.locator('#time').innerText();await page.clock.runFor(500);assert.equal(await page.locator('#time').innerText(),paused);
 async function layout(width,height){
  await page.setViewportSize({width,height});
  const data=await page.evaluate(()=>({w:document.documentElement.scrollWidth,box:document.querySelector('button').getBoundingClientRect().bottom,scroll:document.querySelector('#value').scrollWidth,visible:document.querySelector('#value').clientWidth}));
  assert.ok(data.w<=width&&data.box<=height&&data.scroll<=data.visible+1,JSON.stringify(data));
 }
 await layout(320,640);await layout(360,800);await layout(800,360);
 await b.click();
 const jump=async t=>{const frame=Number(await page.locator('body').getAttribute('data-frame'));await page.clock.runFor((t-frame)*100);return page.locator('#value').innerText();};
 assert.match(await jump(97),/≈ \+/);assert.match(await jump(147),/≈ −/);assert.equal(await jump(151),'—');
 await jump(189);assert.equal(await b.innerText(),'Rejouer');await b.click();assert.equal(await page.locator('#value').innerText(),'—');
 assert.deepEqual(errors,[]);console.log('Simulation, reprise, trois formats, coupure GPS, rejeu, réseau coupé après chargement : OK');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
