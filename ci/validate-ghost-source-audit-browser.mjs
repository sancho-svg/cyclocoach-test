import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {resolve,dirname,posix,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),dir='banc-r18p-fantome-audit-sources';
const sw=await readFile(resolve(root,dir,'sw.js'),'utf8'),manifest=JSON.parse(sw.match(/const ASSETS=(\{[\s\S]*?\});/)[1]);
const keys=Object.keys(manifest);assert.equal(keys.length,58);
const mismatches=[];
for(const [p,h] of Object.entries(manifest)){
 const bytes=await readFile(resolve(root,p)),actual=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 if(actual!==h)mismatches.push({path:p,expected:h,actual});
}
assert.deepEqual(mismatches,[],'Pinned file hashes diverge');
const seen=new Set(),pending=[dir+'/index.html',dir+'/boot.mjs',dir+'/worker.mjs'];
const imports=/(?:^|\n)\s*(?:import\s+(?:[^;'"\n]*?\s+from\s*)?|export\s+[^;'"\n]*?\s+from\s*)['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
while(pending.length){
 const p=pending.pop();if(seen.has(p))continue;seen.add(p);assert.ok(Object.hasOwn(manifest,p),'uncached dependency '+p);
 if(!p.endsWith('.mjs'))continue;
 const s=await readFile(resolve(root,p),'utf8');
 for(const m of s.matchAll(imports)){const x=m[1]??m[2];assert.ok(x.startsWith('.'),'external module '+x);pending.push(posix.normalize(posix.join(posix.dirname(p),x)))}
 for(const m of s.matchAll(/import\s*\(([^)]*)\)/g))assert.match(m[1],/^\s*['"][^'"]+['"]\s*$/,'nonliteral import '+p);
}
assert.deepEqual([...seen].sort(),keys.sort());
console.log('R18P : 58 empreintes et graphe statique vérifiés.');
if(process.argv.includes('--static-only'))process.exit(0);
const server=createServer(async(req,res)=>{try{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 if(p==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Fixture R18P</title>');return}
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
  await ui.goto(origin+'/');await ui.evaluate(async()=>{const {seedBrowserFixture}=await import('/banc-r18k-fantome-consultation-locale/fixture.mjs');await seedBrowserFixture({eligible:true})});
  const before=await ui.evaluate(()=>indexedDB.databases());
  const active=async expected=>assert.deepEqual(await ui.locator('button:enabled').evaluateAll(bs=>bs.map(b=>b.id)),expected);
  await ui.goto(url+'?source=android#consultation');await ui.waitForFunction(()=>!document.querySelector('#prepareOffline').disabled);
  await active(['prepareOffline']);await ui.locator('#prepareOffline').click();
  await ui.waitForFunction(()=>document.querySelector('#cacheState').textContent.includes('58 / 58 ressources vérifiées'),{},{timeout:120000});
  assert.match(await ui.locator('#status').textContent(),/Cache vérifié/);await active([]);
  const cache=await ui.evaluate(async()=>{const c=await caches.open('cyclocoach-r18p-p1-static-v1');return (await c.keys()).map(x=>x.url).sort()});
  assert.deepEqual(cache,keys.map(p=>origin+'/'+p).sort());
  await ui.close();await ctx.setOffline(true);
  ui=await ctx.newPage();ui.on('pageerror',e=>errors.push(String(e.message)));
  await ui.goto(url.replace('index.html','')+'?source=reopen#consultation');await ui.waitForFunction(()=>document.querySelector('#cacheState').textContent.includes('58 / 58 ressources vérifiées'));
  assert.equal(await ui.locator('#prepareOffline').isDisabled(),true);await active(['read']);
  await ui.evaluate(()=>{document.querySelector('#read').click();if([...document.querySelectorAll('button:enabled')].map(x=>x.id).join()!=='cancel')throw Error('wrong busy action');document.querySelector('#cancel').click()});
  assert.equal(await ui.locator('#read').isEnabled(),true);
  assert.match(await ui.locator('#status').textContent(),/Lecture interrompue/);await active(['read']);
  await ui.evaluate(()=>{globalThis.testStages=[];new MutationObserver(()=>testStages.push(document.querySelector('#status').textContent)).observe(document.querySelector('#status'),{childList:true,characterData:true,subtree:true});});
  await ui.locator('#read').click();await ui.waitForFunction(()=>document.querySelector('#status').textContent.includes('Audit terminé'),{},{timeout:120000});
  const stages=await ui.evaluate(()=>testStages);
  assert.ok(stages.some(x=>x.startsWith('Vérification des empreintes')||x.startsWith('Ouverture des archives')||x.startsWith('Reconstruction du catalogue')),JSON.stringify(stages));
  assert.ok(stages.some(x=>x.startsWith('Audit des originaux')||x.startsWith('Comparaison des FIT')||x.startsWith('Vérification finale')),JSON.stringify(stages));
  await active(['export']);
  const pd=ui.waitForEvent('download');await ui.locator('#export').click();const pl=await pd;
  const r=JSON.parse(await readFile(await pl.path(),'utf8'));
  assert.equal(pl.suggestedFilename(),'diagnostic-R18P-sources.json');
  assert.equal(r.schema,'R18P-source-audit-v1');assert.equal(r.status,'read-success');
  assert.equal(r.activities,4);assert.equal(r.roadActivities,4);assert.equal(r.originals,5);
  assert.equal(r.primaryRoad.total,4);assert.equal(r.alternateRoad.total,1);assert.equal(r.pairs.roadPaired,1);
  assert.equal(r.localHistoryRead,true);assert.equal(r.networkAtEnd,false);assert.equal(r.archiveIntegrityVerified,true);
  assert.equal(r.originalFingerprintsRechecked,true);assert.equal(r.originalsPreserved,true);
  assert.equal(r.alternateAutomaticallyPromoted,false);assert.equal(r.referenceApproved,false);assert.equal(r.privateValuesExported,false);
  for(const key of ['trace','coordinates','fingerprints','catalogSource','id','raw'])assert.equal(Object.hasOwn(r,key),false,key);
  await ui.evaluate(async p=>{const c=await caches.open('cyclocoach-r18p-p1-static-v1');await c.delete(p)},origin+'/'+dir+'/audit.mjs');
  await ui.reload();await ui.waitForFunction(()=>document.querySelector('#cacheState').textContent.includes('Préparation non confirmée'));
  assert.equal(await ui.locator('#read').isDisabled(),true);assert.equal(await ui.locator('#export').isDisabled(),true);await active([]);
  await ctx.setOffline(false);await ui.waitForFunction(()=>!document.querySelector('#prepareOffline').disabled);await active(['prepareOffline']);await ui.locator('#prepareOffline').click();await ui.waitForFunction(()=>document.querySelector('#cacheState').textContent.includes('58 / 58 ressources vérifiées'));
  assert.deepEqual((await ui.evaluate(()=>indexedDB.databases())).sort((a,b)=>a.name.localeCompare(b.name)),before.sort((a,b)=>a.name.localeCompare(b.name)));assert.equal(errors.length,0);
  console.log('R18P : préparation, attente réseau, une seule action par étape, annulation, audit des sources et export agrégé validés.');
 }finally{await ctx.close()}
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
