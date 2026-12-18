// Serve the callback for real on loopback. COROS requests are all intercepted.
// No account, external authorization, original data or diagnostic uploads.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {eu,home,resource,key} from './prepare.mjs';
const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
import {example} from '../banc-r21a-bilan-coros/fixture.mjs';
import {example as training} from './indoor-fixture.mjs';
import {witness} from './relecture.mjs';
import {week} from './semaine.mjs';
import {paris} from './sortie.mjs';
const selected=paris(1531065600000);
const helpers=['banc-r8f2-stockage/storage.mjs','banc-r9j-collection/collection.mjs','banc-r8c2-preuves/sources.mjs','banc-r8b-sources/zip.mjs','banc-r8a-inventaire/inventory.mjs','banc-r4p18/historique/a22v3--historique--fit.mjs','banc-r4p18/historique/a22v3--historique--activity.mjs','banc-r8c2-preuves/evidence.mjs','fit.mjs','activity.mjs','banc-r4p18/historique/a22v3--a11--fit-bridge.mjs','banc-r21a-bilan-coros/fit-energy.mjs','banc-r21a-bilan-coros/bilan.mjs'];
const files=['verification/index.html','verification/page.mjs','verification/affichage.mjs','verification/worker.mjs','verification/bilan.mjs','verification/lecture.mjs','verification/horsligne.js','verification/liste.js','ajout.html','ajout-ui.mjs','ajout-local.mjs','ajout-resultat.mjs','catalogue-local.mjs','choix.mjs','manquante.mjs','continuite/rapprochement.mjs','semaine.html','semaine-ui.mjs','semaine.mjs','semaine-local.mjs','semaine-resultat.mjs','interieur.html','interieur-ui.mjs','relecture.mjs','sortie.html','sortie-ui.mjs','sortie.mjs','relance.html','relance-ui.mjs','protection.mjs','retour-local.js','temporaire.mjs','prepare.mjs','controle.mjs','catalogue.mjs','retour.html','retour.mjs'];
const root='/cyclocoach-test/coros-sync/',seen=[];
let base,browser;
const server=createServer(async(req,res)=>{
 const path=req.url.split('?')[0];
 if(helpers.some(h=>path==='/cyclocoach-test/'+h)||/^\/cyclocoach-test\/banc-r(?:[5789][a-z0-9-]+|4p18)\/(?:historique\/)?[a-z0-9-]+\.mjs$/i.test(path)){
  seen.push([req.url,req.headers.referer??'']);
  res.writeHead(200,{'Content-Type':'text/javascript'});
  res.end(await readFile(new URL('../'+path.slice('/cyclocoach-test/'.length),import.meta.url)));return;
 }
 const f=path.slice(root.length);
 if(!req.url.startsWith(root)||!files.includes(f)){res.writeHead(404);res.end();return}
 seen.push([req.url,req.headers.referer??'']);
 const source=(await readFile(new URL('./'+f,import.meta.url),'utf8')).replaceAll(home,base);
 res.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html':'text/javascript','Cache-Control':'no-store'});
 res.end(source);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
base='http://127.0.0.1:'+server.address().port+root;
try{
 browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({viewport:{width:320,height:680},permissions:['clipboard-read','clipboard-write']});
 const recent=Math.floor(Date.now()/1000)-86400;
 let which='query';const calls=[],faults=[];
 const page=await ctx.newPage();page.setDefaultTimeout(7500);
 page.on('response',r=>{if(r.status()===404&&r.url().startsWith(base.split('coros-sync/')[0])) console.log('Missing fixture module',new URL(r.url()).pathname)});
 page.on('pageerror',()=>faults.push('script'));
 await ctx.route('https://mcpeu.coros.com/**',async route=>{
  const req=route.request(),u=req.url();
  const headers={'access-control-allow-origin':new URL(base).origin,'access-control-allow-methods':'GET, POST','access-control-allow-headers':'Content-Type, Authorization, MCP-Protocol-Version'};
  const json=(obj,status=200)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(obj)});
  if(req.method()==='OPTIONS')return json({});
  if(u===eu+'/.well-known/oauth-protected-resource/mcp'){calls.push('resource');return json({resource,authorization_servers:[eu],scopes_supported:['mcp.tools']})}
  if(u===eu+'/.well-known/oauth-authorization-server'){
   calls.push('issuer');return json({issuer:eu,registration_endpoint:eu+'/connect/register',
   authorization_endpoint:eu+'/oauth2/authorize',token_endpoint:eu+'/oauth2/token',revocation_endpoint:eu+'/oauth2/revoke',
   code_challenge_methods_supported:['S256'],token_endpoint_auth_methods_supported:['none'],revocation_endpoint_auth_methods_supported:['none'],
   response_types_supported:['code'],grant_types_supported:['authorization_code'],scopes_supported:['mcp.tools']});
  }
  if(u.startsWith(eu+'/oauth2/authorize?')){
   calls.push('authorize');
   const p=new URL(u).searchParams;
   if(p.has('response_mode')||p.get('scope')!=='mcp.tools'||p.get('redirect_uri')!==base+'retour.html')faults.push('request');
   const target=base+'retour.html'+(which==='fragment'?'#':'?')+'state='+encodeURIComponent(p.get('state'))+
    (which==='refuse'?'&error=access_denied&code=':'&code=sample-fixture')+(which==='mixed'?'#state=other':'');
   return route.fulfill({status:200,contentType:'text/html',body:'<html><body><a id="response" href="'+target+'">Simulation</a></body></html>'});
  }
  if(u===eu+'/oauth2/token'){
   calls.push('exchange');const fields=new URLSearchParams(req.postData());
   if(fields.get('code')!=='sample-fixture'||fields.get('code_verifier')?.length!==43)faults.push('exchange');
   return json({token_type:'Bearer',scope:'mcp.tools',access_token:'fixture-only'});
  }
  if(u===resource){
   const {id,method}=req.postDataJSON();calls.push(method);
   if(method==='tools/call'&&which==='missing'){
    const {name,arguments:args}=req.postDataJSON().params;calls[calls.length-1]=name;
    const text=t=>json({jsonrpc:'2.0',id,result:{content:[{type:'text',text:t}]}});
    if(name==='querySportRecords'){
     if(args.sportTypeCodes.join(',')!=='200,201'||args.limit!==20)faults.push('scope');
     return text('Sport Records (1 records)\n1. Cycling\nTime Window: startTimestamp='+recent+' | endTimestamp='+(recent+2000)+'\nLabelId: 123456789012345678 | SportType: 200');
    }
    if(args.labelId!=='123456789012345678'||args.sportType!==200)faults.push('target');
    if(name==='queryActivitySummary')return text('Workout Time: 0:30:00\nDistance: 10.00 km\nTotal Time: 0:33:20\nCalories: 360 kcal');
    if(name==='downloadActivityFitFiles'){
     if(args.limit!==1)faults.push('limit');
     const blob=Buffer.from(training({sub:7,start:recent-631065600})).toString('base64');
     return json({jsonrpc:'2.0',id,result:{content:[{type:'resource',resource:{blob}}]}});
    }
   }
   if(method==='tools/call'&&which.startsWith('week')){
    const {name,arguments:args}=req.postDataJSON().params;calls[calls.length-1]=name;
    const {first,last}=week(Date.now());
    if(name!=='querySportRecords'||args.startDate!==first.replaceAll('-','')||args.endDate!==last.replaceAll('-','')||
     args.sportTypeCodes.join(',')!=='200,201'||args.limit!==20)faults.push('scope');
    const text='Sport Records (1 records)\n1. Cycling — Unshared Location\nTime Window: startTimestamp='+recent+' | endTimestamp='+(recent+1200)+'\nLabelId: 123456789012345678 | SportType: 200';
    return json({jsonrpc:'2.0',id,result:{content:[{type:'text',text}]}});
   }
   if(method==='tools/call'&&['single','multiple','broken','indoor','uncertain'].includes(which)){
    const sport=['indoor','uncertain'].includes(which)?201:200;
    const {name,arguments:args}=req.postDataJSON().params;calls[calls.length-1]=name;
    const text=t=>json({jsonrpc:'2.0',id,result:{content:[{type:'text',text:t}]}});
    if(name==='querySportRecords'){
     if(args.startDate!==selected.replaceAll('-','')||args.endDate!==args.startDate||args.limit!==2||args.sportTypeCodes.join(',')!==String(sport))faults.push('date');
     return text('Sport Records ('+(which==='multiple'?2:1)+' records)\n1. Cycling\nTime Window: startTimestamp=1531065600 | endTimestamp=1531067600\nLabelId: 123456789012345678 | SportType: '+sport);
    }
    if(args.labelId!=='123456789012345678'||args.sportType!==sport)faults.push('identifier');
    if(name==='queryActivitySummary')return text('Workout Time: 0:30:00\nDistance: 10.00 km\nTotal Time: 0:33:20\nCalories: 360 kcal\nTraining Load: 17\nAerobic TE: 1.4\nAnaerobic TE: 0.2');
    if(name==='downloadActivityFitFiles'){
     if(args.limit!==1)faults.push('limit');
     const blob=which==='broken'?'AAAA':Buffer.from(sport===201?training():example()).toString('base64');
     return json({jsonrpc:'2.0',id,result:{content:[{type:'resource',resource:{blob}}]}});
    }
   }
   if(method==='initialize')return json({jsonrpc:'2.0',id,result:{protocolVersion:'2025-06-18'}});
   if(method==='notifications/initialized')return route.fulfill({status:202,headers,body:''});
   if(method==='tools/list')return json({jsonrpc:'2.0',id,result:{tools:['querySportRecords','queryActivitySummary','queryEvoLab','downloadActivityFitFiles'].map(name=>({name}))}});
  }
  if(u===eu+'/oauth2/revoke'){calls.push('revoke');return json({},which==='uncertain'?500:200)}
  faults.push('unexpected');return route.abort();
 });
 await page.goto(base+'relance.html');
 await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({candidate:'public-fixture',bits:'111100-',http:201,status:'ECART'})),key+'.replacement.v2');
 for(const [name,expected] of [['query','CATALOGUE-1111 · REVOCATION-200 · Q'],['fragment','CATALOGUE-1111 · REVOCATION-200 · F'],['refuse','REFUS · SANS-ECHANGE · Q'],['mixed','DEUX-FORMATS · SANS-ECHANGE · MIXTE']]){
  which=name;calls.length=0;seen.length=0;
  await page.goto(base+'relance.html');assert.equal(calls.length,0);
  await page.getByRole('button',{name:'Autoriser le test temporaire'}).click();
  await page.locator('#response').click();await page.locator('#code:not(:empty)').waitFor();
  assert.equal(await page.locator('#code').textContent(),'R21F2 · EU · '+expected);
  assert.equal(page.url(),base+'retour.html');
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.local),'r21f2');
  assert.equal(await page.evaluate(()=>sessionStorage.length),0);
  assert.equal(seen.filter(([url])=>url===root+'retour.html').length,1);
  assert.ok(!JSON.stringify(seen).match(/sample-fixture|state=|code=|error=|fixture-only/));
  const allow=['resource','issuer','authorize'];
  if(['query','fragment'].includes(name))allow.push('exchange','initialize','notifications/initialized','tools/list','revoke');
  assert.deepEqual(calls,allow);assert.deepEqual(faults,[]);
  await page.getByRole('button',{name:'Copier le résultat'}).click();
  await page.getByText('Résultat copié').waitFor();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'R21F2 · EU · '+expected);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('RESULT-UI R21F2 '+name+' OK, clean callback request');
 }
 for(const [name,expected] of [['single','FIT-VERIFIE'],['multiple','PLUSIEURS'],['broken','INTEGRITE-ECHEC']]){
  which=name;calls.length=0;seen.length=0;
  await page.goto(base+'sortie.html');
  assert.equal(calls.length,0);
  await page.locator('#day').fill(selected);
  await page.getByRole('button',{name:'Lire la sortie et son FIT'}).click();
  await page.locator('#response').click();await page.locator('#code:not(:empty)').waitFor();
  const line='R21G · EU · '+expected+' · REVOCATION-200 · Q';
  assert.equal(await page.locator('#code').textContent(),line);
  assert.equal(await page.evaluate(()=>sessionStorage.length),0);
  assert.equal(await page.evaluate(()=>localStorage.length),1);
  assert.equal(page.url(),base+'retour.html');
  if(name==='single')assert.match(await page.locator('#sport').textContent(),/360 kcal/);
  else assert.ok(await page.locator('#sport').isHidden());
  const allow=['resource','issuer','authorize','exchange','initialize','notifications/initialized','tools/list','querySportRecords'];
  if(which!=='multiple')allow.push('queryActivitySummary','downloadActivityFitFiles');
  allow.push('revoke');assert.deepEqual(calls,allow);assert.deepEqual(faults,[]);
  assert.ok(!JSON.stringify(seen).match(/sample-fixture|state=|code=|error=|fixture-only|123456789012345678/));
  await page.getByRole('button',{name:'Copier le résultat'}).click();await page.getByText('Résultat copié').waitFor();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),line);
  await page.reload();await page.locator('#code:not(:empty)').waitFor();assert.deepEqual(calls,allow);
  console.log('RESULT-UI R21G '+name+' completed without retained FIT or repeated download');
 }
 for(const stage of ['indoor','uncertain']){
  which=stage;calls.length=0;seen.length=0;
  const ref=await witness(training());
  await page.goto(base+'interieur.html#'+ref);
  await page.getByText('Comparaison avec ton archive').waitFor();
  assert.equal(page.url(),base+'interieur.html');
  assert.equal(calls.length,0);
  assert.ok(await page.locator('#go').isDisabled());
  await page.locator('#day').fill(selected);
  await page.getByRole('button',{name:'Lire la séance en intérieur'}).click();
  await page.locator('#response').click();
  const allow=['resource','issuer','authorize','exchange','initialize','notifications/initialized','tools/list','querySportRecords','queryActivitySummary','downloadActivityFitFiles','revoke'];
  if(which==='uncertain'){
   await page.locator('#code:not(:empty)').waitFor();
   assert.equal(await page.locator('#code').textContent(),'R21H · EU · FIT-VERIFIE · NON-CONFIRME · Q');
  }else{
   const next=page.getByRole('button',{name:'Vérifier hors connexion'});
   await next.waitFor();
   assert.match(await page.locator('#sport').textContent(),/Charge COROS 17/);
   await next.click();await page.getByText(/Chrome détecte encore/).waitFor();
   assert.equal(await page.locator('button:enabled').count(),1);
   await ctx.setOffline(true);
   await page.waitForFunction(()=>!navigator.onLine);
   const count=seen.length;
   await next.click();await page.locator('#code:not(:empty)').waitFor();
   const line='R21H · EU · FIT-VERIFIE · REVOCATION-200 · Q · HORS-LIGNE · UNIQUE · ARCHIVE-OK';
   assert.equal(await page.locator('#code').textContent(),line);
   assert.equal(seen.length,count);
   await page.getByRole('button',{name:'Copier le résultat'}).click();await page.getByText('Résultat copié').waitFor();
   assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),line);
   await ctx.setOffline(false);
  }
  assert.equal(await page.evaluate(async()=> (await indexedDB.databases()).filter(x=>x.name.startsWith('cyclocoach-r21h-trial-')).length),0);
  assert.equal(await page.evaluate(()=>sessionStorage.length),0);
  assert.equal(await page.evaluate(()=>localStorage.length),1);
  assert.deepEqual(calls,allow);assert.deepEqual(faults,[]);
  assert.ok(!JSON.stringify(seen).includes(ref));
  assert.ok(!JSON.stringify(seen).match(/sample-fixture|state=|code=|error=|fixture-only|123456789012345678/));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('RESULT-UI R21H '+stage+' OK, one download, no residual trial database');
 }
 for(const [name,expected] of [['week-none','INDEX-ABSENT'],['week-seed','INDEX-OK'],['week-corrupt','INDEX-A-VERIFIER']]){
  which=name;calls.length=0;seen.length=0;
  await page.goto(base+'semaine.html');
  if(name==='week-seed')await page.evaluate(async stamp=>{
   const storage=await import('../banc-r8f2-stockage/storage.mjs');
   const id='a'.repeat(64),plan={schema:'R8D-migration-plan-v1',planReviewable:true,reservations:0,overlappingEntries:0,
    unqualifiedIntervals:0,legacyOnly:0,plannedActivityEntries:1,typeCounts:{unknown:0,road:1,indoor:0,virtual:0},
    originalFilesRepresented:1,corosFiles:1,legacyFiles:0,paired:0,additionalCoros:1};
   const manifest={schema:'R8F-private-manifest-v1',plan,
    settingsAudit:{schema:'R8E-settings-audit-v1',settingsValuesValidated:true,invalid:0,unknown:0,duplicates:0,valid:0},
    activities:[{id,primary:{id,source:'coros'},alternate:null,kind:'road',reviewKey:JSON.stringify([stamp-631065600,1200000,1200000,440000,2,7,'road'])}]};
   const bundle=await storage.seal(new Blob(['demo']),new Blob(['mock']),manifest);
   const db=await storage.openDB();try{await storage.addCandidate(db,bundle)}finally{db.close()}
  },recent);
  if(name==='week-corrupt')await page.evaluate(async()=>{
   const storage=await import('../banc-r8f2-stockage/storage.mjs');
   const db=await storage.openDB();try{
    const b=await storage.readCandidate(db);
    await new Promise((ok,no)=>{const t=db.transaction('archive','readwrite');t.objectStore('archive').put({...b,indexHash:'b'.repeat(64)},'candidate');t.oncomplete=ok;t.onabort=no});
   }finally{db.close()}
  });
  assert.equal(calls.length,0);
  await page.getByRole('button',{name:'Comparer mes sorties'}).click();await page.locator('#response').click();
  await page.locator('#code:not(:empty)').waitFor();
  const line='R21K · EU · LISTE-OK · REVOCATION-200 · Q · '+expected;
  assert.equal(await page.locator('#code').textContent(),line);
  assert.match(await page.locator('#sport').textContent(),/Sur route · 1/);
  if(name==='week-seed')assert.match(await page.locator('#sport').textContent(),/Probablement déjà présentes · 1/);
  else assert.doesNotMatch(await page.locator('#sport').textContent(),/Sans correspondance/);
  assert.equal(await page.evaluate(async()=>(await indexedDB.databases()).length),name==='week-none'?0:1);
  assert.equal(await page.evaluate(()=>localStorage.length),1);
  assert.equal(await page.evaluate(()=>sessionStorage.length),0);
  assert.ok(!JSON.stringify(seen).match(/sample-fixture|state=|code=|error=|fixture-only|123456789012345678|Unshared/));
  await page.getByRole('button',{name:'Copier le résultat'}).click();await page.getByText('Résultat copié').waitFor();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),line);
  await page.reload();await page.locator('#code:not(:empty)').waitFor();
  assert.deepEqual(calls,['resource','issuer','authorize','exchange','initialize','notifications/initialized','tools/list','querySportRecords','revoke']);
  assert.deepEqual(faults,[]);
  console.log('RESULT-UI R21K '+name+' one list, no FIT, no repeated call, no private fields copied');
 }
 which='missing';calls.length=0;seen.length=0;
 await page.goto(base+'ajout.html');
 const startBtn=page.getByRole('button',{name:'Rechercher et lire un FIT'});
 await startBtn.click();await page.locator('#code:not(:empty)').waitFor();
 assert.equal(await page.locator('#code').textContent(),'R21L · EU · COLLECTION');
 assert.deepEqual(calls,[]);
 await page.evaluate(async()=>{
  if(location.hostname!=='127.0.0.1')throw Error('Local test only');
  const storage=await import('../banc-r8f2-stockage/storage.mjs');
  await new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(storage.DB_NAME);r.onsuccess=ok;r.onerror=no});
  const {crc32}=await import('../banc-r8b-sources/zip.mjs');
  const {qualifiedFixture}=await import('../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs');
  const {prepareBundle}=await import('../banc-r8f2-stockage/sources.mjs');
  const live=await import('../banc-r9k-storage/store.mjs');
  function stored(name,raw){
 const n=new TextEncoder().encode(name),b=new Uint8Array(raw),l=30+n.length+b.length,c=46+n.length,out=new Uint8Array(l+c+22),v=new DataView(out.buffer),u16=(p,x)=>v.setUint16(p,x,true),u32=(p,x)=>v.setUint32(p,x,true),crc=crc32(b);
 u32(0,0x04034b50);u16(4,20);u32(14,crc);u32(18,b.length);u32(22,b.length);u16(26,n.length);out.set(n,30);out.set(b,30+n.length);
 u32(l,0x02014b50);u16(l+4,20);u16(l+6,20);u32(l+16,crc);u32(l+20,b.length);u32(l+24,b.length);u16(l+28,n.length);out.set(n,l+46);u32(l+c,0x06054b50);u16(l+c+8,1);u16(l+c+10,1);u32(l+c+12,c);u32(l+c+16,l);return out.buffer;
}
  const raw=qualifiedFixture({start:900000000,elapsed:100}),id=await storage.hash(raw);
  const fit=Array.from(new Uint8Array(raw),v=>v.toString(16).padStart(2,'0')).join('');
  const doc={format:'CycloCoach',version:1,settings:[{id:'profile',value:{rest:50,threshold:150,max:180}}],rides:[{id,fit}]};
  const seed=await prepareBundle(new Blob([JSON.stringify(doc)]),new Blob([stored('test.fit',raw)]));
  const db=await storage.openDB();try{await storage.addCandidate(db,seed)}finally{db.close()}
  const db2=await live.openDB(undefined,{create:true});
  try{await live.append(db2,seed,[new Blob([qualifiedFixture({start:900004000})])])}finally{db2.close()}
 });
 const num=()=>page.evaluate(async()=>{
  const live=await import('../banc-r9k-storage/store.mjs');
  const db=await live.openDB();try{return (await live.snapshot(db)).files.length}finally{db.close()}
 });
 const before=['resource','issuer','authorize','exchange','initialize','notifications/initialized','tools/list','querySportRecords'];
 for(const scenario of ['no-confirm','confirm','already']){
  calls.length=0;seen.length=0;
  await page.goto(base+'ajout.html');
  await startBtn.click();await page.locator('#response').click();
  await page.locator('#code:not(:empty), #go:enabled').first().waitFor({timeoutMs:15000});
  if(scenario!=='already'){
   const button=page.getByRole('button',{name:'Ajouter et sauvegarder'});
   assert.equal(await page.locator('#go').textContent(),'Ajouter et sauvegarder',await page.locator('#code').textContent());
   assert.equal(await num(),1);
   assert.deepEqual(calls,[...before,'queryActivitySummary','downloadActivityFitFiles','revoke']);
   if(scenario==='no-confirm'){
    await page.reload();await page.locator('#code:not(:empty)').waitFor();assert.equal(await num(),1);continue;
   }
   await button.click();
   await page.locator('#code:not(:empty)').waitFor({timeoutMs:15000});
   assert.equal(await page.locator('#code').textContent(),'R21L · EU · FIT-VERIFIE · REVOCATION-200 · Q · AJOUT-VERIFIE');
   assert.equal(await num(),2);
   assert.ok(await page.evaluate(async()=>{
    const store=await import('../banc-r9p-generations/generations.mjs');
    const db=await store.openDB();try{return (await store.validate(await store.read(db))).files.length===2}finally{db.close()}
   }));
  }else{
   assert.equal(await page.locator('#code').textContent(),'R21L · EU · RIEN-A-AJOUTER · REVOCATION-200 · Q');
   assert.deepEqual(calls,[...before,'revoke']);assert.equal(await num(),2);
  }
  assert.equal(await page.evaluate(()=>sessionStorage.length),0);
  assert.ok(!JSON.stringify(seen).match(/sample-fixture|state=|code=|error=|fixture-only|123456789012345678/));
  assert.deepEqual(faults,[]);
 }
 console.log('RESULT-UI R21L preflight, no consent no write, verified import and backup, next scan no download OK');
 // Reuse the two local synthetic FITs from the R21L integration test.
 const beforeOffline=calls.slice();
 const murl=base+'verification/index.html';
 await page.goto(murl);
 await page.getByRole('button',{name:'Préparer le test'}).click();
 await page.locator('#code:not(:empty), #go:enabled').first().waitFor({timeoutMs:20000});
 assert.equal(await page.locator('#go').textContent(),'Tester hors connexion',await page.locator('#code').textContent());
 // Browser background update checks can bypass the simulated offline flag.
 // Stop the origin itself so no asset can be obtained over HTTP.
 const stopped=new Promise((ok,no)=>server.close(err=>err?no(err):ok()));
 server.closeAllConnections();await stopped;
 assert.equal(server.listening,false);
 await ctx.setOffline(true);
 await page.waitForFunction(()=>!navigator.onLine);
 const seenBefore=seen.length;
 await page.getByRole('button',{name:'Tester hors connexion'}).click();
 await page.locator('#code:not(:empty)').waitFor({timeoutMs:15000});
 const mline='R21M · HORS-LIGNE · FIT-OK · COPIE-OK · UNIQUE';
 assert.equal(await page.locator('#code').textContent(),mline);
 assert.match(await page.locator('#numbers').textContent(),/360/);
 assert.equal(await page.locator('button:enabled').count(),1);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.getByRole('button',{name:'Copier le résultat'}).click();
 await page.getByText('Résultat copié').waitFor();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),mline);
 await page.close();
 const opened=await ctx.newPage();opened.setDefaultTimeout(12000);
 await opened.goto(murl);
 const reopen=opened.getByRole('button',{name:'Vérifier le dernier ajout'});
 await reopen.click();await opened.locator('#code:not(:empty)').waitFor();
 assert.equal(await opened.locator('#code').textContent(),mline);
 assert.equal(seen.length,seenBefore);
 assert.deepEqual(calls,beforeOffline);
 console.log('RESULT-UI R21M reload and fresh tab offline, saved original, duplicate and private clipboard OK');
 await opened.evaluate(async()=>{
  if(location.hostname!=='127.0.0.1')throw Error('Local test only');
  const db=await new Promise((ok,no)=>{const r=indexedDB.open('cyclocoach-r9p-generations-v1');r.onerror=no;r.onsuccess=()=>ok(r.result)});
  try{await new Promise((ok,no)=>{const t=db.transaction('snapshots','readwrite');t.objectStore('snapshots').put(new Blob(['damaged fixture']),2);t.oncomplete=ok;t.onabort=no})}finally{db.close()}
 });
 await opened.reload();await reopen.click();await opened.locator('#code:not(:empty)').waitFor();
 assert.equal(await opened.locator('#code').textContent(),'R21M · SAUVEGARDE');
 assert.ok(await opened.locator('#panel').isHidden());
 assert.equal(seen.length,seenBefore);
 assert.deepEqual(calls,beforeOffline);
 console.log('RESULT-UI R21M damaged local backup refused offline, no network OK');
}finally{await browser?.close();if(server.listening)server.close()}
