import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {roadFixture} from '../banc-r17m-fantome-gps-lacunes/fixture.mjs';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {resolve,dirname,posix,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),dir='banc-r18x-fantome-capture-prospective';
const sw=await readFile(resolve(root,dir,'sw.js'),'utf8'),manifest=JSON.parse(sw.match(/const ASSETS=(\{[\s\S]*?\});/)[1]);
const keys=Object.keys(manifest);assert.equal(keys.length,21);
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
console.log('R18X : 21 empreintes et graphe statique vérifiés.');
if(process.argv.includes('--static-only'))process.exit(0);

const server=createServer(async(req,res)=>{try{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 if(p==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Fixture R18X</title>');return}
 if(!/^\/banc-[a-zA-Z0-9-]+\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(mjs|js|html)$/.test(p)&&!/^\/h5d810\/[a-zA-Z0-9_-]+\.mjs$/.test(p))throw Error();
 res.writeHead(200,{'Content-Type':extname(p)==='.html'?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'});
 res.end(await readFile(resolve(root,'.'+p)));
 }catch{res.writeHead(404);res.end()}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;
try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844},isMobile:true,hasTouch:true}),origin='http://127.0.0.1:'+server.address().port,url=origin+'/'+dir+'/index.html';
  await ctx.addInitScript(()=>{
  let sec=-6,callback=null,onerror=null;
  const epoch=631065600000+1165399200*1000;
  Date.now=()=>epoch+sec*1000;
  Object.defineProperty(performance,'now',{value:()=>100000+sec*1000});
  Object.defineProperty(navigator,'geolocation',{value:{watchPosition(fn,err){callback=fn;onerror=err;window.syntheticWatchActive=true;return 1},clearWatch(){callback=null;onerror=null;window.syntheticWatchActive=false}}});
  Object.defineProperty(navigator,'wakeLock',{value:{async request(){const lock=new EventTarget();lock.released=false;lock.release=async()=>{lock.released=true;lock.dispatchEvent(new Event('release'))};return lock}}});
  window.denySyntheticPermission=()=>onerror?.({code:1});
  window.emitSyntheticFix=(s,lat,speed)=>{sec=s;callback?.({timestamp:Date.now(),coords:{latitude:lat,longitude:.2,accuracy:5,speed}})};
 });
 let ui=await ctx.newPage(),errors=[];ui.on('pageerror',e=>errors.push(String(e.message)));
 const active=async expected=>assert.deepEqual(await ui.locator('button:enabled').evaluateAll(bs=>bs.map(b=>b.id)),expected);
 const waitEnabled=async id=>ui.waitForFunction(id=>!document.getElementById(id).disabled,id);
 try{
  await ui.goto(url);await waitEnabled('prepareOffline');await active(['prepareOffline']);await ui.locator('#prepareOffline').click();
  await ui.waitForFunction(()=>document.querySelector('#cacheState').textContent.includes('21 / 21 ressources vérifiées'),{},{timeout:120000});
  await active([]);await ctx.setOffline(true);await waitEnabled('gps');await active(['gps']);
  await ui.locator('#gps').click();await ui.waitForFunction(()=>window.syntheticWatchActive===true);
  await ui.evaluate(()=>denySyntheticPermission());await waitEnabled('gps');await active(['gps']);
  await ui.locator('#gps').click();await ui.waitForFunction(()=>window.syntheticWatchActive===true);
  await ui.evaluate(()=>{for(let i=-6;i<=-4;i++)emitSyntheticFix(i,49,0)});
  await waitEnabled('start');await active(['start']);
  await ui.locator('#start').click();await waitEnabled('stop');await active(['stop']);
  for(let i=-3;i<=104;i++){await ui.evaluate(i=>emitSyntheticFix(i,49+Math.max(0,Math.min(i,100))*6/111194.9266,i>0&&i<100?6:0),i)}
  assert.match(await ui.locator('#counts').textContent(),/108 position/);
  await ui.locator('#stop').click();await waitEnabled('fit');await active(['fit']);
  await ui.close();ui=await ctx.newPage();ui.on('pageerror',e=>errors.push(String(e.message)));
  await ui.goto(url);await waitEnabled('fit');await active(['fit']);
  await ui.locator('#file').setInputFiles({name:'synthetic.fit',mimeType:'application/octet-stream',buffer:Buffer.from(roadFixture())});
  await waitEnabled('export');await active(['export']);assert.match(await ui.locator('#result').textContent(),/101 \/ 101/);
  const pd=ui.waitForEvent('download');await ui.locator('#export').click();const dl=await pd;
  const raw=await readFile(await dl.path(),'utf8'),q=JSON.parse(raw);
  assert.equal(dl.suggestedFilename(),'diagnostic-R18X-reference.json');assert.equal(q.trace.continuous,true);assert.equal(q.storageConfirmed,true);assert.equal(q.referenceApproved,false);assert.equal(q.comparison.status,'candidate-for-manual-review');assert.equal(q.comparison.matched,101);assert.equal(q.comparison.combinedTraceCreated,false);
  assert(!/latitude|longitude|"lat"|"lon"|startedAt|endedAt|[a-f0-9]{64}/.test(raw));
  await active(['erase']);await ui.locator('#erase').click();await ui.waitForFunction(()=>document.querySelector('#status').textContent.includes('supprimé'));await active([]);
  assert.deepEqual(errors,[]);assert.equal(await ui.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  console.log('R18X : acquisition simulée hors connexion, conservation, réouverture, comparaison FIT isolée, diagnostic anonyme, suppression et commande unique validés.');
 }finally{await ctx.close()}
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
