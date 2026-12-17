import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,'..');
const requests=[];let serverOffline=false;
const server=createServer(async(req,res)=>{
 try{
  const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
  if(!path.startsWith(root+sep)||!['.mjs','.html','.css','.js'].includes(extname(path)))throw Error('invalid path');
  requests.push(req.url);if(serverOffline){res.writeHead(503);res.end();return;}const data=await readFile(path);res.writeHead(200,{'Content-Type':{'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html'}[extname(path)],'Cache-Control':'no-store'});res.end(data);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
const results=[],run=async(name,fn)=>{await fn();results.push(name);};
try{
 const {chromium}=process.env.CYCLOCOACH_PLAYWRIGHT?await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href):createRequire(import.meta.url)('playwright');
 browser=await chromium.launch({headless:true,...(process.env.CYCLOCOACH_CHROMIUM?{executablePath:process.env.CYCLOCOACH_CHROMIUM,args:['--no-sandbox']}: {})});
 const ctx=await browser.newContext({viewport:{width:360,height:800}}),page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(String(e.message)));
 const origin='http://127.0.0.1:'+server.address().port,url=origin+'/banc-r20c-compteur-pente/index.html';
 let external=0;page.on('request',req=>{if(!req.url().startsWith(origin))external++;});
 await run('actual SHA cache prepared; exactly one button enabled',async()=>{
  await page.goto(url);await page.waitForFunction(()=>!document.querySelector('#start').disabled,{},{timeout:20000});
  assert.match(await page.locator('#cache').innerText(),/9 \/ 9/);
  assert.equal(await page.locator('button:enabled').count(),1);
  assert.equal(await page.locator('#grade').innerText(),'—');
 });
 const layout=async(w,h)=>{
  await page.setViewportSize({width:w,height:h});
  const data=await page.evaluate(()=>{const a=document.querySelector('.slope'),b=document.querySelector('.cadence');const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return {size:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,aVisible:x.left>=0&&x.right<=innerWidth,bVisible:y.left>=0&&y.right<=innerWidth,side:y.left>=x.right&&Math.abs(x.top-y.top)<2,children:[...document.querySelectorAll('.number')].map(e=>({width:e.clientWidth,scroll:e.scrollWidth,font:parseFloat(getComputedStyle(e).fontSize)})),noElevation:/dénivelé|D\+/.test(document.querySelector('.meter').innerText)};});
  assert.equal(data.size,data.scroll);assert.ok(data.aVisible&&data.bVisible&&data.side);assert.equal(data.noElevation,false);assert.ok(data.children.every(x=>x.scroll<=x.width+1&&x.font>=22));
 };
 await run('portrait 320/360 and landscape 800x360: priority metrics visible, no D+',async()=>{await layout(320,640);await layout(360,800);await layout(800,360);await page.setViewportSize({width:360,height:800});});
 await run('real offline reload and simulation, server denies all network assets',async()=>{
  serverOffline=true;const n=requests.length;await ctx.setOffline(true);await page.reload();await page.waitForFunction(()=>!document.querySelector('#start').disabled,{},{timeout:20000});assert.ok(requests.slice(n).every(x=>x==='/banc-r20c-compteur-pente/sw.js'),JSON.stringify(requests.slice(n)));
  await page.evaluate(()=>{window.framesSeen=[];const panel=document.body;new MutationObserver(()=>{if(!panel.dataset.frame)return;window.framesSeen.push({d:Number(panel.dataset.frame),grade:document.querySelector('#grade').textContent,target:document.querySelector('#target').textContent,state:panel.dataset.source,phase:document.querySelector('#phase').textContent,enabled:!document.querySelector('#start').disabled});}).observe(panel,{attributes:true,attributeFilter:['data-frame']});});
  await page.click('#start');await page.waitForFunction(()=>Number(document.body.dataset.frame)>=100);await layout(320,640);await layout(800,360);await page.setViewportSize({width:360,height:800});await page.waitForFunction(()=>document.querySelector('#phase').textContent==='Simulation terminée',{},{timeout:16000});
  const xs=await page.evaluate(()=>window.framesSeen);
  assert.ok(xs.length>=110);assert.ok(xs.every(x=>!x.enabled));
  assert.ok(xs.some(x=>x.grade==='0,0 %'&&x.target==='93–96'));
  assert.ok(xs.some(x=>x.grade==='+5,0 %'&&x.target==='89–91'));
  assert.ok(xs.some(x=>x.grade==='−4,0 %'&&x.target==='—'));
  assert.ok(xs.some(x=>x.grade.startsWith('≈')&&x.target==='—'));
  const losses=xs.filter(x=>[515,520,525].includes(x.d));assert.equal(losses.length,3);assert.ok(losses.every(x=>x.grade==='—'&&x.target==='—'));
  assert.equal(await page.locator('#grade').innerText(),'—');assert.equal(await page.locator('#target').innerText(),'—');
  assert.equal(await page.locator('button:enabled').count(),1);assert.ok(requests.slice(n).every(x=>x==='/banc-r20c-compteur-pente/sw.js'),JSON.stringify(requests.slice(n)));
 });
 await run('cache integrity failure visibly disables sole action',async()=>{
  await page.evaluate(async()=>{const c=await caches.open('cyclocoach-r20c-compteur-pente-v2');await c.put(new URL('style.css',location.href),new Response('bad content',{headers:{'Content-Type':'text/css'}}));});
  await page.reload();await page.waitForFunction(()=>document.querySelector('#cache').textContent.includes('non vérifiée'),{},{timeout:15000});
  assert.equal(await page.locator('#start').isDisabled(),true);
 });
 assert.equal(external,0);assert.deepEqual(errors,[]);console.log(JSON.stringify({total:results.length,passed:results.length,results,realNavigation:false,realCadenceTarget:false,externalRequests:external}));
 await ctx.close();
}finally{await browser?.close();await new Promise(r=>server.close(r));}
