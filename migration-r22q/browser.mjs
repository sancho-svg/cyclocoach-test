import {readFile} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {fixture} from '../migration-r22m/fixture.mjs';
const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
const old='https://sancho-svg.github.io/cyclocoach-test/',prefix=old+'migration-r22q/',root=fileURLToPath(new URL('../',import.meta.url));
const browser=await chromium.launch({headless:true});
try{
 const ctx=await browser.newContext({viewport:{width:360,height:740},serviceWorkers:'block'});let outside=0;
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());if(!u.href.startsWith(old)||u.search){outside++;return r.abort()}
  const path=u.pathname.slice('/cyclocoach-test/'.length),p=resolve(root,path);
  if(relative(root,p).startsWith('..')||!['.mjs','.js','.html'].some(x=>p.endsWith(x))){outside++;return r.abort()}
  try{const body=path==='migration-r22q/seed.html'?'<html><title>Synthetic seed</title></html>':await readFile(p);await r.fulfill({status:200,body,contentType:p.endsWith('.html')?'text/html':'text/javascript'})}catch{await r.fulfill({status:404})}
 });
 const p=await ctx.newPage(),binary=Array.from(new Uint8Array(await (await fixture()).arrayBuffer()));
 await p.goto(prefix+'seed.html');
 await p.evaluate(async binary=>{
  const {readBackup}=await import('../banc-r9n-backup/backup.mjs');const {seed,collection}=await readBackup(new Blob([new Uint8Array(binary)]));
  const {hash}=await import('../banc-r8f2-stockage/storage.mjs'),{crc16}=await import('../banc-r4p18/historique/a22v3--a09--fit-bridge.mjs'),{qualifiedFixture}=await import('../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs');
  const setup=(name,fn)=>new Promise((ok,no)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>fn(r.result);r.onsuccess=()=>{r.result.close();ok()};r.onerror=no});
  await setup('cyclocoach-r8f-archives-isolated-v1',db=>db.createObjectStore('archive').put(seed,'candidate'));
  await setup('cyclocoach-r9k-independent-fits-v1',db=>{const s=db.createObjectStore('fits');collection.files.forEach((f,i)=>s.add(f,i+1));s.put(collection.head,'head')});
  const doc=JSON.parse(await seed.json.text()),r=doc.rides[0],exact=Uint8Array.from(r.fit.match(/../g),h=>parseInt(h,16)).buffer;
  const alt=await collection.files[0].arrayBuffer(),u=new Uint8Array(alt),v=new DataView(alt);v.setUint16(2,2101,true);v.setUint16(12,crc16(u.subarray(0,12)),true);v.setUint16(u.length-2,crc16(u.subarray(0,-2)),true);
  const rows=[];for(const buffer of [exact,alt])rows.push({id:await hash(buffer),buffer,report:{example:'fictitious'}});
  await setup('CycloCoach-H5-D810-CANDIDATE',db=>{const s=db.createObjectStore('rides',{keyPath:'id'});for(const r of rows)s.put(r);db.createObjectStore('settings',{keyPath:'id'}).put(doc.settings[0])});
  const {parseGPX}=await import('../h5d810/h6g3g6c46-gpx.mjs'),b=new TextEncoder().encode('<gpx><trk><trkseg><trkpt lat="48" lon="0"/><trkpt lat="48.001" lon="0"/></trkseg></trk></gpx>'),id=await hash(b);
  await setup('CycloCoach-GPX-C41-parcours',db=>db.createObjectStore('gpx',{keyPath:'id'}).put({id,original:new Blob([b]),name:'synthetic.gpx',parsed:parseGPX(b)}));
  await setup('cyclocoach-antoine-p1-private',db=>db.createObjectStore('voice').put(new Uint8Array(44).buffer,'pack'));
  for(const n of [1,2,5,6,7])await setup('cyclocoach-terrain-guide-g'+n,db=>{db.createObjectStore('rides').put({id:'sim',version:'Terrain-guide-G'+n},'sim');if(n>=5)db.createObjectStore('private-traces').put({schema:'R18X-phone-trace-v1',phase:'readying',points:[]},'sim')});
  const {empty:a}=await import('../h5d810/h6d2-planner.mjs'),{emptyTracking:b0}=await import('../h5d810/h6d2-tracking.mjs'),{empty:c}=await import('../h5d810/h6g3a-tracking.mjs');
  localStorage.setItem('cyclocoach-h6d1-local-v1',JSON.stringify(a()));localStorage.setItem('cyclocoach-h6d2-tracking-v1',JSON.stringify(b0()));localStorage.setItem('cyclocoach-h6g3a2-tracking-v2',JSON.stringify(c()));
 },binary);
 const r=await p.evaluate(async()=>{
  const {build}=await import('./source.mjs'),{unpack,seal,unseal}=await import('./container.mjs');
  // Only test override: impossible to fabricate the exact private validation pack.
  let refused=false;try{await build({expectedExact:1})}catch{refused=true}
  const b=await build({expectedExact:1,verifyVoice:async x=>{if(x.byteLength!==44)throw Error('fixture')}});
  const m=await unpack(await unseal(await seal(b,'phrase fictive assez longue'),'phrase fictive assez longue'));
  return {refused,exact:m.exact.length,alt:m.entries.filter(x=>x.kind==='alternate-fit').length,reports:m.entries.filter(x=>x.kind==='candidate-report').length,voice:m.entries.filter(x=>x.kind==='voice').length,gpx:m.entries.filter(x=>x.kind==='gpx').length,legacy:m.entries.filter(x=>x.kind==='legacy').length,traces:m.entries.filter(x=>x.kind==='terrain-trace').length};
 });
 assert.deepEqual(r,{refused:true,exact:1,alt:1,reports:2,voice:1,gpx:1,legacy:3,traces:3});assert.equal(await p.evaluate(async()=>(await indexedDB.databases()).length),10);assert.equal(outside,0);
 console.log('RESULT-UI R22Q old source, alternate FIT only, reports, GPX, voice rejection and fixture path, legacy and field traces, encrypted roundtrip, no writes or external requests OK');
}finally{await browser.close()}
