// Tests de G4 sur Chromium : capteurs, GPS et anti-veille fictifs.
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {runStatusTests,cadenceReport} from '../terrain-guide-g4/status.mjs';
import {UnifiedRows} from '../terrain-guide-g4/unified.mjs';
import {allShadowTests} from '../terrain-guide-g4/shadow.mjs';
import {reviewG4} from '../audit-terrain-g4/review.mjs';
import {runG4ReviewTests} from '../audit-terrain-g4/tests.mjs';
const st=allShadowTests();assert.equal(st.total,92);assert.equal(st.passed,92,JSON.stringify(st.checks.filter(x=>!x.ok)));
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),base=resolve(root,'terrain-guide-g4');
const sw=await readFile(resolve(base,'sw.js'),'utf8'),manifest=sw.match(/paths=(\[[^\n]*?\]),\s*hashes=(\[[^\n]*?\]);/);
assert.ok(manifest);const paths=JSON.parse(manifest[1]),hashes=JSON.parse(manifest[2]);
assert.equal(paths.length,11);assert.equal(hashes.length,paths.length);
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
console.log('G4 intégrité statique : 11/11 ; logique cadence : 14/14 ; flux intégré : conforme.');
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
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:393,height:873},timezoneId:'Europe/Paris',locale:'fr-FR'});
 await ctx.addInitScript(()=>{
  // Only test browser, never installed in the application.
  const devices=[];let cadenceSilent=false,wake=null,move=false,position=0;
  Object.defineProperty(window,'__g4Test',{value:{move(){move=true},silenceCadence(v){cadenceSilent=v===true},releaseWake(){return wake?.release()}},configurable:false});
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
  let gpsTimer=null;set('geolocation',{watchPosition(cb){gpsTimer=setInterval(()=>{if(move)position+=5;cb({timestamp:Date.now(),coords:{latitude:position/111194.9266,longitude:0,accuracy:1,speed:move?10:0,altitude:100+position*.052,altitudeAccuracy:.2,heading:0}})},500);return 1},clearWatch(){clearInterval(gpsTimer);gpsTimer=null}});
  set('wakeLock',{request:async()=>{const l=new EventTarget();wake=l;l.released=false;l.release=async()=>{l.released=true;l.dispatchEvent(new Event('release'))};return l}});
 });
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e.message)));
 const url='http://127.0.0.1:'+server.address().port+'/terrain-guide-g4/';
 await page.goto(url);await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await page.reload();
 const ready=()=>page.waitForFunction(()=>document.querySelector('#cache').textContent.includes('11/11 ressources vérifiées. Banc prêt.'),undefined,{timeout:60000});
 await ready();await page.locator('#consent').check();assert.equal(await page.locator('#start').isDisabled(),true);
 await ctx.setOffline(true);await page.waitForFunction(()=>!navigator.onLine&&!document.querySelector('#start').disabled,undefined,{timeout:15000});
 await page.locator('#start').click();
 await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Deux autorisations mémorisées requises'),undefined,{timeout:15000});
 assert.equal(await page.locator('#stop').isDisabled(),true);
 await page.evaluate(()=>localStorage.setItem('cyclocoach-known-ble-v1',JSON.stringify({heart:'fixture-heart',cadence:'fixture-cadence'})));
 await page.locator('#start').click();
 await page.waitForFunction(()=>document.querySelector('#heart').textContent.includes('130 bpm')&&document.querySelector('#cadence').textContent.includes('90 tr/min'),undefined,{timeout:20000});
 await page.waitForFunction(()=>document.querySelector('#dura').textContent.includes('Deux mesures observées'),undefined,{timeout:10000});
 await page.evaluate(()=>window.__g4Test.move());
 await page.waitForFunction(()=>document.querySelector('#target').textContent==='89–91',undefined,{timeout:35000});
 assert.ok(await page.locator('#grade').textContent().then(x=>x.includes('%')));
 await page.locator('#stop').click();await page.waitForFunction(()=>!document.querySelector('#export').disabled,undefined,{timeout:10000});
 const promise=page.waitForEvent('download');await page.locator('#export').click();const dl=await promise;const d=JSON.parse(await readFile(await dl.path(),'utf8'));
 assert.equal(d.version,'Terrain-guide-G4');assert.equal(d.cache.passed,11);assert.equal(d.statusTests.passed,14);
 assert.equal(d.networkAtStart,false);assert.equal(d.networkAtExport,false);assert.ok(d.ble.bothObservedAt!==null);assert.ok(d.rows.some(r=>r.heartValid&&r.cadenceValid));
 assert.equal(d.shadowFault,null);assert.equal(d.shadowTests.passed,92);assert.equal(d.shadowTests.total,92);assert.equal(d.shadow.mode,'silent-observation');assert.equal(d.shadow.audioActive,false);assert.equal(d.shadow.routeGuidanceActive,false);assert.equal(d.shadow.prescriptionActive,false);assert.ok(d.rows.some(r=>r.shadow?.target?.join(',')==='89,91'));assert.ok(d.rows.some(r=>r.shadow?.gradeLong>4.5));assert.ok(d.shadow.distanceQualifiedM>=100);assert.ok(d.shadow.rollingMs>0);
 const audited=await reviewG4(JSON.stringify(d));assert.equal(audited.shadowError,null);assert.equal(audited.shadow.status,'coherent');assert.ok(audited.shadow.targetRows>0);assert.deepEqual(d.ble.cadenceStatus,cadenceReport(d.rows));assert.ok(d.rows.every(r=>!('lat' in r)&&!('lon' in r)&&!('latitude' in r)&&!('longitude' in r)));
 assert.ok(!JSON.stringify(d).includes('fixture-heart')&&!JSON.stringify(d).includes('fixture-cadence'));
 await page.waitForFunction(()=>document.querySelector('#save').textContent.includes('Copie locale enregistrée'),undefined,{timeout:10000});
 await page.reload();await ready();assert.equal(await page.evaluate(()=>navigator.onLine),false);
 const p2=page.waitForEvent('download');await page.locator('#recover').click();const d2=JSON.parse(await readFile(await (await p2).path(),'utf8'));
 assert.equal(d2.id,d.id);assert.deepEqual(d2.rows,d.rows);assert.deepEqual(errors,[]);
 console.log('G4 92/92 contrôles silencieux, pente GPS et cible fictive enregistrées.');
 console.log('G4 navigateur : cache 11/11, blocage en ligne, refus sans associations, acquisition fictive simultanée, diagnostic, réouverture et récupération hors connexion conformes.');
 // Deuxième sortie fictive : silence radio avec GATT maintenu, retour des mesures,
 // puis perte de l'anti-veille. Vérifier la clôture et la sauvegarde, sans toucher au code G4.
 await page.locator('#consent').check();
 await page.waitForFunction(()=>!document.querySelector('#start').disabled,undefined,{timeout:15000});
 await page.locator('#start').click();
 await page.waitForFunction(()=>document.querySelector('#cadence').textContent.includes('90 tr/min'),undefined,{timeout:20000});
 await page.evaluate(()=>window.__g4Test.silenceCadence(true));
 await page.waitForFunction(()=>document.querySelector('#cadence').textContent.includes('paquets anciens'),undefined,{timeout:10000});
 await page.waitForTimeout(1200);
 await page.evaluate(()=>window.__g4Test.silenceCadence(false));
 await page.waitForFunction(()=>document.querySelector('#cadence').textContent.includes('90 tr/min'),undefined,{timeout:20000});
 await page.evaluate(()=>window.__g4Test.releaseWake());
 await page.waitForFunction(()=>document.querySelector('#detail').textContent==='Protection anti-veille perdue'&&!document.querySelector('#export').disabled,undefined,{timeout:10000});
 const secondPromise=page.waitForEvent('download');await page.locator('#export').click();
 const second=JSON.parse(await readFile(await (await secondPromise).path(),'utf8'));
 assert.notEqual(second.id,d.id);assert.equal(second.reason,'Protection anti-veille perdue');
 assert.ok(second.rows.some(r=>r.cadenceState==='packet-stale'&&r.cadenceLinked===true&&r.cadenceRpm===null));
 assert.ok(second.rows.some(r=>r.cadenceState==='measured'));
 assert.deepEqual(second.ble.cadenceStatus,cadenceReport(second.rows));
 assert.equal(second.networkAtExport,false);assert.deepEqual(errors,[]);
 await page.waitForFunction(()=>document.querySelector('#save').textContent.includes('Copie locale enregistrée'),undefined,{timeout:10000});
 await page.reload();await ready();
 const secondRecovery=page.waitForEvent('download');await page.locator('#recover').click();
 const restored=JSON.parse(await readFile(await (await secondRecovery).path(),'utf8'));
 assert.equal(restored.id,second.id);assert.equal(restored.reason,second.reason);assert.deepEqual(restored.rows,second.rows);
 assert.deepEqual(errors,[]);
 console.log('G4 interruptions : silence de cadence avec liaison maintenue, reprise, arrêt anti-veille et récupération du diagnostic final conformes.');

 await ctx.close();
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}


const rt=await runG4ReviewTests();assert.equal(rt.total,18);assert.equal(rt.passed,18,JSON.stringify(rt.checks.filter(c=>!c.ok)));console.log('G4 analyse locale : '+rt.passed+'/'+rt.total+' ; diagnostic navigateur rejoue et FIT fictif.');
