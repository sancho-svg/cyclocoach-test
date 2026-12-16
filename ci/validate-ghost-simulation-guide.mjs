import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {resolve,dirname,posix,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),dir='banc-r18s-fantome-simulation-guidee';
const sw=await readFile(resolve(root,dir,'sw.js'),'utf8'),manifest=JSON.parse(sw.match(/const ASSETS=(\{[\s\S]*?\});/)[1]);
const keys=Object.keys(manifest);assert.equal(keys.length,19);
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
console.log('R18S : 19 empreintes et graphe statique vérifiés.');
if(process.argv.includes('--static-only'))process.exit(0);

const server=createServer(async(req,res)=>{try{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 if(p==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Fixture R18S</title>');return}
 if(!/^\/banc-[a-zA-Z0-9-]+\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(mjs|js|html)$/.test(p)&&!/^\/h5d810\/[a-zA-Z0-9_-]+\.mjs$/.test(p))throw Error();
 res.writeHead(200,{'Content-Type':extname(p)==='.html'?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'});
 res.end(await readFile(resolve(root,'.'+p)));
 }catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;
try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844},isMobile:true,hasTouch:true}),origin='http://127.0.0.1:'+server.address().port,url=origin+'/'+dir+'/index.html';
 let ui=await ctx.newPage(),errors=[];ui.on('pageerror',e=>errors.push(String(e.message)));
 try{
  await ui.goto(origin+'/');const before=await ui.evaluate(()=>indexedDB.databases());
  const active=async expected=>assert.deepEqual(await ui.locator('button:enabled').evaluateAll(bs=>bs.map(b=>b.id)),expected);
  await ui.goto(url+'?source=android#simulation');await ui.waitForFunction(()=>!document.querySelector('#prepareOffline').disabled);
  await active(['prepareOffline']);await ui.locator('#prepareOffline').click();
  await ui.waitForFunction(()=>document.querySelector('#cacheState').textContent.includes('19 / 19 ressources vérifiées'),{},{timeout:120000});
  await active([]);
  await ui.close();await ctx.setOffline(true);
  ui=await ctx.newPage();ui.on('pageerror',e=>errors.push(String(e.message)));
  await ui.goto(url.replace('index.html','')+'?source=reopen#simulation');await ui.waitForFunction(()=>document.querySelector('#cacheState').textContent.includes('19 / 19 ressources vérifiées'));
  await active(['read']);await ui.evaluate(()=>{document.querySelector('#read').click();if([...document.querySelectorAll('button:enabled')].map(x=>x.id).join()!=='cancel')throw Error('wrong busy action');document.querySelector('#cancel').click()});
  await active(['read']);assert.match(await ui.locator('#status').textContent(),/Simulation interrompue/);
  await ui.evaluate(()=>{globalThis.testStages=[];new MutationObserver(()=>{const s=document.querySelector('#scene'),d=document.querySelector('#delta');if(!s.hidden)testStages.push({delta:d.textContent,phase:document.querySelector('#phase').textContent,note:document.querySelector('#note').textContent,ghostHidden:document.querySelector('#ghostMarker').style.display==='none',width:document.documentElement.scrollWidth,viewport:innerWidth,sceneTop:s.getBoundingClientRect().top,sceneBottom:s.getBoundingClientRect().bottom})}).observe(document.querySelector('#scene'),{childList:true,characterData:true,subtree:true});});
  await ui.locator('#read').click();await active(['cancel']);
  await ui.waitForFunction(()=>document.querySelector('#status').textContent.includes('Simulation terminée'),{},{timeout:90000});await active(['export']);
  const stages=await ui.evaluate(()=>testStages);
  for(const label of ['À égalité','Avance : 2 s','Retard : 2 s','Écart masqué','1:01','0:30','0:10','0:00'])assert.ok(stages.some(x=>x.delta===label),label);
  assert.ok(stages.some(x=>x.phase.includes('Signal GPS')&&x.delta==='Écart masqué'&&x.ghostHidden));
  assert.ok(stages.some(x=>x.note.includes('provisoire')));
  assert.ok(stages.some(x=>x.note.includes('conditions le permettent')));
  assert.ok(stages.every(x=>x.width<=x.viewport+1),'horizontal overflow');
  assert.ok(stages.every(x=>x.sceneTop>=0&&x.sceneBottom<=844),'scene clipped at portrait viewport');
  await ui.setViewportSize({width:844,height:390});assert.equal(await ui.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  const pd=ui.waitForEvent('download');await ui.locator('#export').click();const pl=await pd;
  const r=JSON.parse(await readFile(await pl.path(),'utf8'));assert.equal(pl.suggestedFilename(),'diagnostic-R18S-fantome.json');
  assert.equal(r.status,'simulation-success');assert.equal(r.total,12);assert.equal(r.passed,12);assert.equal(r.simulationOnly,true);
  assert.equal(r.referenceApproved,false);assert.equal(r.activePrescription,false);assert.equal(r.privateValuesExported,false);
  assert.deepEqual(await ui.evaluate(()=>indexedDB.databases()),before);assert.equal(errors.length,0);
  console.log('R18S : 19 ressources, simulation hors connexion, 12/12 vérifications, annulation et export, affichage mobile contrôlés.');
 }finally{await ctx.close()}
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
