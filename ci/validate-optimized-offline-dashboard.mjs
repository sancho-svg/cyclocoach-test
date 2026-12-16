import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {resolve,dirname,posix,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),dir='banc-r16x-tableau-optimise';
const sw=await readFile(resolve(root,dir,'sw.js'),'utf8'),manifest=JSON.parse(sw.match(/const ASSETS=(\{[\s\S]*?\});/)[1]);
const keys=Object.keys(manifest);assert.equal(keys.length,79);
const mismatches=[];
for(const [p,h] of Object.entries(manifest)){
 const bytes=await readFile(resolve(root,p)),actual=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 if(actual!==h)mismatches.push({path:p,expected:h,actual});
}
assert.deepEqual(mismatches,[],'Pinned file hashes diverge');
const seen=new Set(),pending=[dir+'/index.html',dir+'/boot.mjs'];
const imports=/(?:^|\n)\s*(?:import\s+(?:[^;'"\n]*?\s+from\s*)?|export\s+[^;'"\n]*?\s+from\s*)['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
while(pending.length){
 const p=pending.pop();if(seen.has(p))continue;seen.add(p);assert.ok(Object.hasOwn(manifest,p),'uncached dependency '+p);
 if(!p.endsWith('.mjs'))continue;
 const s=await readFile(resolve(root,p),'utf8');
 for(const m of s.matchAll(imports)){const x=m[1]??m[2];assert.ok(x.startsWith('.'),'external module '+x);pending.push(posix.normalize(posix.join(posix.dirname(p),x)))}
 for(const m of s.matchAll(/import\s*\(([^)]*)\)/g))assert.match(m[1],/^\s*['"][^'"]+['"]\s*$/,'nonliteral import '+p);
}
assert.deepEqual([...seen].sort(),keys.sort());
console.log('R16X : 79 empreintes et graphe statique vérifiés.');
const server=createServer(async(req,res)=>{try{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 if(p==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Fixture R16X</title>');return}
 if(!/^\/banc-[a-zA-Z0-9-]+\/[a-zA-Z0-9_-]+\.(mjs|js|html)$/.test(p)&&!/^\/banc-r4p18\/historique\/[a-zA-Z0-9_-]+\.mjs$/.test(p)&&!/^\/h5d810\/[a-zA-Z0-9_-]+\.mjs$/.test(p))throw Error();
 res.writeHead(200,{'Content-Type':extname(p)==='.html'?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'});
 res.end(await readFile(resolve(root,'.'+p)));
 }catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;
try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({acceptDownloads:true}),origin='http://127.0.0.1:'+server.address().port,url=origin+'/'+dir+'/index.html';
 let ui=await ctx.newPage(),errors=[];ui.on('pageerror',e=>errors.push(String(e.message)));
 try{
  await ui.goto(origin+'/');await ui.evaluate(async()=>{const {seedBrowserFixture}=await import('/banc-r16t-coach-comparaisons/tests.mjs');await seedBrowserFixture()});
  const before=await ui.evaluate(()=>indexedDB.databases());
  await ui.goto(url);await ui.waitForFunction(()=>document.querySelector('#module').textContent==='R16X-P1 prêt.');
  assert.equal(await ui.evaluate(()=>navigator.serviceWorker.controller),null);
  await ui.locator('#prepareOffline').click();
  await ui.waitForFunction(()=>document.querySelector('#cacheState').textContent.includes('79 / 79 ressources vérifiées'),{},{timeout:120000});
  const cache=await ui.evaluate(async()=>{const c=await caches.open('cyclocoach-r16x-p1-static-v1');return (await c.keys()).map(x=>x.url).sort()});
  assert.deepEqual(cache,keys.map(p=>origin+'/'+p).sort());
  await ui.close();await ctx.setOffline(true);
  ui=await ctx.newPage();ui.on('pageerror',e=>errors.push(String(e.message)));
  await ui.goto(url);await ui.waitForFunction(()=>document.querySelector('#module').textContent==='R16X-P1 prêt.');
  await ui.waitForFunction(()=>document.querySelector('#cacheState').textContent.includes('79 / 79 ressources vérifiées'));
  assert.equal(await ui.locator('#prepareOffline').isDisabled(),true);
  await ui.locator('#read').click();await ui.waitForFunction(()=>document.querySelector('#phase').textContent.includes('Contexte local lu'));
  await ui.locator('#compare').click();await ui.waitForFunction(()=>document.querySelector('#phase').textContent.includes('Comparaisons locales terminées'));
  assert.match(await ui.locator('#pairRows').textContent(),/85–89 → 90–94/);assert.match(await ui.locator('#analysisCount').textContent(),/ouverture : 1 — résultats réutilisés/);
  const pd=ui.waitForEvent('download');await ui.locator('#pairExport').click();const pl=await pd;
  const pj=JSON.parse(await readFile(await pl.path(),'utf8'));assert.equal(pj.localHistoryRead,true);assert.equal(pj.fullAnalyses,1);assert.equal(pj.reused,true);assert.equal(pj.networkAtEnd,false);assert.equal(pj.privateValuesExported,false);assert.equal(pj.gridChangeAuthorized,false);
  // Remove one public asset and require a failed audit; online repair only that asset.
  await ui.evaluate(async p=>{const c=await caches.open('cyclocoach-r16x-p1-static-v1');await c.delete(p)},origin+'/banc-r16t-coach-comparaisons/comparisons-view.mjs');
  await ui.locator('#checkOffline').click();await ui.waitForFunction(()=>document.querySelector('#cacheState').textContent.includes('Préparation non confirmée'));
  await ctx.setOffline(false);await ui.waitForFunction(()=>!document.querySelector('#prepareOffline').disabled);
  await ui.locator('#prepareOffline').click();await ui.waitForFunction(()=>document.querySelector('#cacheState').textContent.includes('79 / 79 ressources vérifiées'));
  // Missing boot module must be recoverable on a fresh online navigation.
  await ui.evaluate(async p=>{const c=await caches.open('cyclocoach-r16x-p1-static-v1');await c.delete(p)},origin+'/'+dir+'/boot.mjs');
  await ui.reload();await ui.waitForFunction(()=>document.querySelector('#module').textContent==='R16X-P1 prêt.');
  await ui.waitForFunction(()=>document.querySelector('#cacheState').textContent.includes('79 / 79 ressources vérifiées'));
  assert.deepEqual((await ui.evaluate(()=>indexedDB.databases())).sort((a,b)=>a.name.localeCompare(b.name)),before.sort((a,b)=>a.name.localeCompare(b.name)));
  assert.equal(errors.length,0);
  console.log('R16X : préparation, fermeture/réouverture hors ligne, calculs, diagnostic, cache manquant, réparation, préservation des registres validés.');
 }finally{await ctx.close()}
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
