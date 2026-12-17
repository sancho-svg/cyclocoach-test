import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {example} from './fixture.mjs';
const prefix='/banc-r21a-bilan-coros/';
const allowed=new Set(['/fit.mjs','/activity.mjs','/banc-r4p18/historique/a22v3--a11--fit-bridge.mjs',
 ...['index.html','app.mjs','worker.mjs','bilan.mjs','fit-energy.mjs'].map(x=>prefix+x)]);
const server=createServer(async(req,res)=>{
 if(!allowed.has(req.url)){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':req.url.endsWith('html')?'text/html':'text/javascript'});
 res.end(await readFile(new URL('..'+req.url,import.meta.url)));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 const {chromium}=process.env.CYCLOCOACH_PLAYWRIGHT?await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href):createRequire(import.meta.url)('playwright');
 browser=await chromium.launch({headless:true,...(process.env.CYCLOCOACH_CHROMIUM?{executablePath:process.env.CYCLOCOACH_CHROMIUM,args:['--no-sandbox']}: {})});
 const ctx=await browser.newContext({viewport:{width:320,height:640}}),page=await ctx.newPage(),errors=[];
 page.setDefaultTimeout(4500);page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')console.log(m.text())});
 await page.goto('http://127.0.0.1:'+server.address().port+prefix+'index.html');
 await page.getByText(/Lecteur prêt/).waitFor();
 assert.equal(await page.locator('button:enabled').count(),1);
 let requests=0;ctx.on('request',()=>requests++);await ctx.setOffline(true);
 const file=opts=>({name:'exemple.fit',mimeType:'application/octet-stream',buffer:Buffer.from(example(opts))});
 const select=async arr=>{const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.locator('button').click()]);await picker.setFiles(arr)};
 await select([file(),file({created:900000087})]);
 await page.getByText(/Copies regroupées\s*:\s*1/).waitFor();
 assert.deepEqual(await page.locator('strong').allTextContents(),['360','720']);
 for(const [width,height] of [[320,640],[360,740],[800,380]]){
  await page.setViewportSize({width,height});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 await select([file({hr:120}),file({hr:125})]);
 await page.getByText(/chevauchent/).waitFor();
 assert.deepEqual(await page.locator('strong').allTextContents(),['—','—']);
 await select([{...file(),buffer:Buffer.from('abc')}]);
 await page.getByText(/refusés\s*:\s*1/).waitFor();
 assert.equal(await page.locator('strong').count(),0);
 await select([file({cal:222})]);await page.getByText('222',{exact:true}).waitFor();
 assert.equal(requests,0);assert.deepEqual(errors,[]);console.log('R21A Chromium OK');
}finally{await browser?.close();server.close()}
