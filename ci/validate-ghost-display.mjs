import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const server=createServer(async(req,res)=>{try{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 if(!/^\/banc-[a-zA-Z0-9-]+\/(?:[a-zA-Z0-9-]+\/)*[a-zA-Z0-9_-]+\.(mjs|html)$/.test(p)&&!/^\/h5d810\/[a-zA-Z0-9_-]+\.mjs$/.test(p))throw Error();
 res.writeHead(200,{'Content-Type':extname(p)==='.html'?'text/html; charset=utf-8':'text/javascript; charset=utf-8'});
 res.end(await readFile(resolve(root,'.'+p)));
 }catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;
try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({viewport:{width:393,height:873}}),ui=await ctx.newPage(),errors=[];
 ui.on('pageerror',e=>errors.push(String(e.message)));
 try{
  await ui.goto('http://127.0.0.1:'+server.address().port+'/banc-r17h-fantome-affichage/index.html');
  await ui.waitForFunction(()=>document.querySelector('#status').textContent==='R17H-P1 prêt.');
  await ctx.setOffline(true);
  await ui.locator('#ahead').click();
  assert.match(await ui.locator('#comparison').textContent(),/Avance estimée/);
  assert.equal(await ui.locator('#ghost').getAttribute('visibility'),'visible');
  assert.equal(await ui.locator('#cyclist').getAttribute('visibility'),'visible');
  await ui.locator('#behind').click();assert.match(await ui.locator('#comparison').textContent(),/Retard estimé/);
  await ui.locator('#equal').click();assert.equal(await ui.locator('#comparison').textContent(),'Écart non établi');
  await ui.locator('#loss').click();assert.equal(await ui.locator('#comparison').textContent(),'Comparaison suspendue');
  for(const k of ['cyclist','ghost'])assert.equal(await ui.locator('#'+k).getAttribute('visibility'),'hidden');
  assert.equal(await ui.locator('#cadence').textContent(),'89–91 tr/min');
  await ui.locator('#reset').click();assert.equal(await ui.locator('#cyclist').getAttribute('visibility'),'visible');
  assert.equal(await ui.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(errors.length,0);
  console.log('R17H : scénarios avance, retard, incertitude, perte GPS, cadence permanente, réinitialisation et largeur mobile réussis après chargement hors réseau.');
 }finally{await ctx.close()}
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
