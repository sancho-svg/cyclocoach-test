// Tests de G9 sur Chromium : capteurs, GPS et anti-veille fictifs.
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {runStatusTests,cadenceReport} from '../terrain-guide-g9/status.mjs';
import {UnifiedRows} from '../terrain-guide-g9/unified.mjs';
import {allShadowTests} from '../terrain-guide-g9/shadow.mjs';
const st=allShadowTests();assert.equal(st.total,92);assert.equal(st.passed,92,JSON.stringify(st.checks.filter(x=>!x.ok)));
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),base=resolve(root,'terrain-guide-g9');
const sw=await readFile(resolve(base,'sw.js'),'utf8'),manifest=sw.match(/paths=(\[[^\n]*?\]),\s*hashes=(\[[^\n]*?\]);/);
assert.ok(manifest);const paths=JSON.parse(manifest[1]),hashes=JSON.parse(manifest[2]);
assert.equal(paths.length,15);assert.equal(hashes.length,paths.length);
const seen=new Set();
for(let i=0;i<paths.length;i++){const p=resolve(base,paths[i]);assert.ok(p.startsWith(base+sep)&&!seen.has(p));seen.add(p);assert.equal(createHash('sha256').update(await readFile(p)).digest('hex'),hashes[i],paths[i]);}
const t=runStatusTests();assert.equal(t.passed,14);assert.equal(t.total,14);
const u=new UnifiedRows(),h={linked:true,valid:true,value:130},valid={linked:true,valid:true,value:90,detail:'mesurée'};
const row=(s,c)=>u.sample({elapsedMs:s*1000,utcMs:1700000000000+s*1000,mono:s*1000,latest:null,lastGps:null,heart:h,cadence:c,screenHeld:true});
assert.equal(row(0,valid).cadenceRpm,90);
assert.equal(row(1,{linked:true,valid:false,detail:'aucun tour récent'}).cadenceState,'no-recent-crank');
assert.equal(row(2,{linked:true,valid:false,detail:'signal perdu'}).cadenceRpm,null);
assert.equal(row(4,{linked:false,valid:false}).cadenceState,'gatt-unlinked');
assert.equal(row(4,valid),null);
const q=cadenceReport(u.rows);assert.equal(q.rows,4);assert.equal(q.missingRows,1);assert.equal(q.counts.measured,1);assert.equal(q.counts['no-recent-crank'],1);assert.equal(q.counts['packet-stale'],1);assert.equal(q.counts['gatt-unlinked'],1);
console.log('G9 intégrité statique : 15/15 ; logique cadence : 14/14 ; flux intégré : conforme.');
const prefix=process.env.CYCLOCOACH_PLAYWRIGHT;assert.ok(prefix);
const {chromium}=await import(pathToFileURL(resolve(prefix,'node_modules/playwright/index.mjs')).href);
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css'};
const server=createServer(async(req,res)=>{try{
 const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);if(path.split('/').some(s=>s.startsWith('.')))throw Error();
 let f=resolve(root,'.'+path);if(!f.startsWith(base+sep)&&f!==base)throw Error();if((await stat(f)).isDirectory())f=resolve(f,'index.html');
 if(!seen.has(f)&&f!==resolve(base,'sw.js'))throw Error();
 res.writeHead(200,{'Content-Type':types[extname(f)]??'application/octet-stream','Cache-Control':'no-store'});res.end(await readFile(f));
 }catch{res.writeHead(404);res.end('Not found')}});
await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)});
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.CYCLOCOACH_CHROMIUM?{executablePath:process.env.CYCLOCOACH_CHROMIUM}: {})});
 const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:393,height:873},timezoneId:'Europe/Paris',locale:'fr-FR'});
 await ctx.addInitScript(()=>{
  // Only test browser, never installed in the application.
  const devices=[];let cadenceSilent=false,wake=null,move=false,position=0,verticalKnown=true;
  Object.defineProperty(window,'__g9Test',{value:{move(){move=true},still(){move=false},silenceCadence(v){cadenceSilent=v===true},releaseWake(){return wake?.release()},missingVertical(){verticalKnown=false}},configurable:false});
  const set=(k,v)=>Object.defineProperty(navigator,k,{value:v,configurable:true});
  for(const kind of ['heart','cadence']){
   const device=new EventTarget(),characteristic=new EventTarget();device.id='fixture-'+kind;
   let timer=null,rev=0,ticks=0;
   const packet=()=>{if(kind==='cadence'&&cadenceSilent)return;let b;if(kind==='heart'){b=new DataView(new Uint8Array([0,130]).buffer)}else{rev=(rev+1)%65536;ticks=(ticks+683)%65536;b=new DataView(new ArrayBuffer(5));b.setUint8(0,2);b.setUint16(1,rev,true);b.setUint16(3,ticks,true)}
    characteristic.value=b;characteristic.dispatchEvent(new Event('characteristicvaluechanged'));};
   characteristic.startNotifications=async()=>{if(!timer)timer=setInterval(packet,kind==='heart'?500:670);return characteristic};
   device.gatt={connected:false,async connect(){this.connected=true;return this},async getPrimaryService(){return {getCharacteristic:async()=>characteristic}},disconnect(){this.connected=false;clearInterval(timer);timer=null;device.dispatchEvent(new Event('gattserverdisconnected'))}};
   devices.push(device);
  }
  set('bluetooth',{getDevices:async()=>devices});
  let gpsTimer=null;set('geolocation',{watchPosition(cb){gpsTimer=setInterval(()=>{if(move)position+=5;cb({timestamp:Date.now(),coords:{latitude:48+position/111194.9266,longitude:0.1,accuracy:1,speed:move?10:0,altitude:100+position*.052,altitudeAccuracy:verticalKnown?.2:null,heading:0}})},500);return 1},clearWatch(){clearInterval(gpsTimer);gpsTimer=null}});
  set('wakeLock',{request:async()=>{const l=new EventTarget();wake=l;l.released=false;l.release=async()=>{l.released=true;l.dispatchEvent(new Event('release'))};return l}});
 });

 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e.message)));
 const url='http://127.0.0.1:'+server.address().port+'/terrain-guide-g9/';
 await page.goto(url);await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await page.reload();
 const ready=()=>page.waitForFunction(()=>document.querySelector('#cache').textContent.includes('15/15 ressources vérifiées. Banc prêt.'),undefined,{timeout:60000});
 const activeButtons=()=>page.locator('button:enabled').count();
 await ready();assert.equal(await page.locator('#start').isEnabled(),true);assert.equal(await page.locator('#batteryStart').isEnabled(),true);await page.locator('#start').click();await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Cochez la case'));await page.locator('#consent').check();await page.locator('#start').click();await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Coupez Wi-Fi'));assert.equal(await page.locator('#stop').isDisabled(),true);
 await ctx.setOffline(true);await page.waitForFunction(()=>!navigator.onLine&&!document.querySelector('#start').disabled,undefined,{timeout:15000});
 assert.equal(await activeButtons(),1);await page.locator('#start').click();
 await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Deux autorisations mémorisées requises'),undefined,{timeout:15000});
 assert.equal(await page.locator('#stop').isDisabled(),true);
 await page.evaluate(()=>localStorage.setItem('cyclocoach-known-ble-v1',JSON.stringify({heart:'fixture-heart',cadence:'fixture-cadence'})));
 await page.locator('#start').click();
 await page.waitForFunction(()=>document.querySelector('#heart').textContent.includes('130 bpm')&&document.querySelector('#cadence').textContent.includes('90 tr/min'),undefined,{timeout:20000});
 await page.waitForFunction(()=>document.querySelector('#trace').textContent.includes('Trace GPS privée :')&&document.querySelector('#instruction').textContent==='Roulez normalement',undefined,{timeout:20000});
 assert.equal(await activeButtons(),1);assert.equal(await page.locator('#stop').isEnabled(),true);
 await page.waitForFunction(()=>document.querySelector('#dura').textContent.includes('Deux mesures observées'),undefined,{timeout:10000});
 assert.ok((await page.locator('#gradeReason').textContent()).length>0);await page.evaluate(()=>window.__g9Test.move());await page.waitForFunction(()=>document.querySelector('#target').textContent==='89–91',undefined,{timeout:35000});
 await page.evaluate(()=>window.__g9Test.missingVertical());await page.waitForFunction(()=>document.querySelector('#target').textContent==='—');await page.waitForFunction(()=>document.querySelector('#grade').textContent.startsWith('≈')&&document.querySelector('#target').textContent==='—',undefined,{timeout:35000});assert.ok((await page.locator('#gradeReason').textContent()).includes('précision verticale inconnue'));await page.evaluate(()=>window.__g9Test.still());await page.waitForTimeout(6000);
 await page.locator('#stop').click();await page.waitForFunction(()=>!document.querySelector('#export').disabled,undefined,{timeout:10000});assert.equal(await activeButtons(),1);
 await page.waitForFunction(()=>document.querySelector('#save').textContent.includes('Copie locale enregistrée'),undefined,{timeout:10000});
 const dp=page.waitForEvent('download');await page.locator('#export').click();const d=JSON.parse(await readFile(await (await dp).path(),'utf8'));
 assert.equal(d.version,'Terrain-guide-G9');assert.equal(d.cache.passed,15);assert.equal(d.networkAtStart,false);assert.equal(d.privateTrace.phase,'finished');assert.ok(d.privateTrace.points>5);assert.equal(d.privateTrace.coordinatesExported,false);assert.equal(d.privateTrace.referenceApproved,false);assert.equal(d.shadow.routeGuidanceActive,false);assert.equal(d.shadow.audioActive,false);assert.ok(d.rows.some(r=>r.heartValid&&r.cadenceValid));assert.ok(d.guideSignals.events.some(e=>e.type==='phase'&&e.phase==='roulage-1'));assert.equal(d.guideSignals.audibilityVerified,false);assert.ok(d.shadow.gradeReasons.qualified>0);assert.ok(d.rows.some(r=>r.shadow?.gradeReason==='qualified'));assert.ok(d.rows.some(r=>r.shadow?.trend?.reason==='indicative-only'&&r.shadow.gradeLong===null&&r.shadow.target===null));assert.ok(d.shadow.trendCounts['indicative-only']>0); 
 assert.ok(!JSON.stringify(d).includes('fixture-heart')&&!JSON.stringify(d).includes('fixture-cadence'));assert.ok(!d.rows.some(r=>'latitude'in r||'lon'in r||'lat'in r));assert.ok(!('points' in d.privateTrace)||typeof d.privateTrace.points==='number');
 const privateStored=await page.evaluate(async id=>{const db=await new Promise((ok,no)=>{const r=indexedDB.open('cyclocoach-terrain-guide-g9',1);r.onsuccess=()=>ok(r.result);r.onerror=no;});const raw=await new Promise((ok,no)=>{const r=db.transaction('private-traces').objectStore('private-traces').get(id);r.onsuccess=()=>ok(r.result);r.onerror=no;});db.close();return {phase:raw?.phase,count:raw?.points.length,hasCoordinates:raw?.points.every(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon))};},d.id);assert.equal(privateStored.phase,'finished');assert.ok(privateStored.hasCoordinates);assert.equal(privateStored.count,d.privateTrace.points);
 assert.equal(await page.locator('#restart').isEnabled(),true);assert.equal(await activeButtons(),1);await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('#restart').click()]);await ready();assert.equal(await page.locator('#start').isEnabled(),true);assert.equal(await page.locator('#batteryStart').isEnabled(),true);await page.locator('#recoverMode').check();await page.waitForFunction(()=>!document.querySelector('#recover').disabled,undefined,{timeout:10000});assert.equal(await activeButtons(),1);
 const backupP=page.waitForEvent('download');await page.locator('#recover').click();const backup=JSON.parse(await readFile(await (await backupP).path(),'utf8'));assert.equal(backup.id,d.id);assert.deepEqual(backup.rows,d.rows);assert.deepEqual(errors,[]);
 console.log('G9 navigateur : 15 ressources, départ hors ligne conditionnel, seul bouton activé, GPS et BLE fictifs, trace privée séparée, aucune coordonnée exportée, sauvegarde et récupération conformes.');
 await ctx.close();
}finally{await browser?.close();await new Promise(r=>server.close(r));}
