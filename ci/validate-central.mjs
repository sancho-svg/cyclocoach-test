// Validation CI en environnement vierge. Aucune donnée personnelle.
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const folder=process.env.CYCLOCOACH_CENTRAL_SCOPE??'banc-central';
assert.ok(['banc-central','banc-central-r10z','banc-central-r11h','banc-central-r11j','banc-central-r11k','banc-central-r11m','banc-central-r11p','banc-central-r11r'].includes(folder));
const base=resolve(root,folder);
const sw=await readFile(resolve(base,'sw.js'),'utf8');
const manifest=sw.match(/paths=(\[[^\n]*?\]),hashes=(\[[^\n]*?\]);/);
assert.ok(manifest,'Manifeste absent');
const paths=JSON.parse(manifest[1]),hashes=JSON.parse(manifest[2]);
assert.ok(paths.length>0&&paths.length===hashes.length);
const seen=new Set();
for(let i=0;i<paths.length;i++){
 const path=resolve(base,paths[i]);
 assert.ok(path.startsWith(root+sep)&&!seen.has(path),'Chemin invalide ou dupliqué');
 seen.add(path);
 const content=await readFile(path);
 assert.equal(createHash('sha256').update(content).digest('hex'),hashes[i],'Empreinte invalide : '+paths[i]);
}
console.log('Intégrité statique : '+paths.length+'/'+paths.length);
const html=await readFile(resolve(base,'index.html'),'utf8'), entry=html.match(/<script type="module" src="([^"]+)"/)?.[1];
assert.ok(entry&&(folder==='banc-central-r10z'?entry==='../banc-central/app-r10z.mjs':/^[\w.-]+\.mjs$/.test(entry)),'Entrée inconnue');
const app=await readFile(resolve(base,entry),'utf8'),expected=Number(app.match(/expected:(\d+),onStage/)?.[1]),version=app.match(/cache\.version==='([^']+)'/)?.[1];
assert.ok(Number.isInteger(expected)&&expected>0&&version,'Version de banc non reconnue');
assert.ok(app.includes('cache.passed==='+paths.length)&&app.includes('cache.total==='+paths.length),'Compteurs divergents');
const prefix=process.env.CYCLOCOACH_PLAYWRIGHT;
assert.ok(prefix,'Playwright doit être installé dans un dossier de test indépendant');
const {chromium}=await import(pathToFileURL(resolve(prefix,'node_modules/playwright/index.mjs')).href);
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.css':'text/css'};
const server=createServer(async(req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  if(path.split('/').some(s=>s.startsWith('.')))throw Error('Chemin interdit');
  let file=resolve(root,'.'+path);
  if(!file.startsWith(root+sep))throw Error('Chemin interdit');
  if((await stat(file)).isDirectory())file=resolve(file,'index.html');
  if(!seen.has(file)&&file!==resolve(base,'sw.js'))throw Error('Ressource hors manifeste');
  const bytes=await readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)]??'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
 }catch{res.writeHead(404);res.end('Not found')}
});
await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)});
let browser;
try{
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext({acceptDownloads:true,timezoneId:'Europe/Paris',locale:'fr-FR'});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(String(e.message)));
 const url='http://127.0.0.1:'+server.address().port+'/'+folder+'/';
 await page.goto(url);
 await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
 await page.reload();
 await page.waitForFunction(n=>document.querySelector('#cache')?.textContent.includes(n+'/'+n+' ressources vérifiées. Banc prêt.'),paths.length,{timeout:180000});
 console.log('Cache réel du navigateur : '+paths.length+'/'+paths.length);
 await context.setOffline(true);
 await page.waitForFunction(()=>navigator.onLine===false,undefined,{timeout:30000});
 await page.waitForFunction(n=>document.querySelector('#status')?.textContent.includes(n+'/'+n+' contrôles réussis.'),expected,{timeout:240000});
 await page.waitForFunction(()=>document.querySelector('#export')?.disabled===false,undefined,{timeout:240000});
 const downloadPromise=page.waitForEvent('download');await page.locator('#export').click();const download=await downloadPromise;
 const diagnostic=JSON.parse(await readFile(await download.path(),'utf8'));
 assert.equal(diagnostic.version,version);assert.equal(diagnostic.cache.passed,paths.length);assert.equal(diagnostic.cache.total,paths.length);assert.equal(diagnostic.cache.ok,true);
 assert.equal(diagnostic.simulation.total,expected);assert.equal(diagnostic.simulation.passed,expected);
 assert.equal(diagnostic.simulation.checks.length,expected);assert.ok(diagnostic.simulation.checks.every(c=>c.ok===true));
 assert.equal(diagnostic.networkAtEnd,false);assert.equal(diagnostic.interrupted,false);
 // Profil neuf : le refus de lire un historique absent est normal, jamais une réussite fictive.
 assert.equal(diagnostic.report,null,'Une base vierge ne doit pas produire un historique réel');
 assert.equal(diagnostic.refusal,'refused','L’absence d’historique doit être signalée');
 if(['banc-central-r11m','banc-central-r11p','banc-central-r11r'].includes(folder)){
 assert.ok(diagnostic.validationTrace.failure);
 await context.setOffline(false);await page.waitForFunction(()=>navigator.onLine&&!document.querySelector('#export').disabled);
 const ep=page.waitForEvent('download');await page.locator('#export').click();const saved=JSON.parse(await readFile(await (await ep).path(),'utf8'));
 assert.equal(saved.exportedOnline,true);assert.equal(saved.networkAtEnd,false);assert.equal(saved.liveContextRevalidatedAtExport,false);assert.deepEqual(saved.validationTrace,diagnostic.validationTrace);assert.equal(saved.refusal,diagnostic.refusal);
 await context.setOffline(true);
 }
 assert.deepEqual(errors,[],'Erreur JavaScript non capturée');
 console.log('Contrôles du banc : '+expected+'/'+expected+' ; historique réel absent, refus attendu.');
 await page.reload();
 await page.waitForFunction(n=>document.querySelector('#cache')?.textContent.includes(n+'/'+n+' ressources vérifiées. Banc prêt.'),paths.length,{timeout:180000});
 assert.equal(await page.evaluate(()=>navigator.onLine),false);
 console.log('Réouverture hors connexion : conforme.');
 await context.close();

 // Deuxième contexte isolé : vrais FIT binaires synthétiques, aucune donnée utilisateur.
 const populated=await browser.newContext({acceptDownloads:true,timezoneId:'Europe/Paris',locale:'fr-FR'});
 const p=await populated.newPage(),popErrors=[];p.on('pageerror',e=>popErrors.push(String(e.message)));p.on('dialog',d=>d.accept());
 await p.goto(url);await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await p.reload();
 await p.waitForFunction(n=>document.querySelector('#cache')?.textContent.includes(n+'/'+n+' ressources vérifiées. Banc prêt.'),paths.length,{timeout:180000});
 await p.evaluate(async()=>{
  const {qualifiedFixture}=await import('../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs');
  const {describe}=await import('../banc-r8c2-preuves/sources.mjs');
  const {auditSettings}=await import('../banc-r8e-parametres/settings.mjs');
  const {seal,openDB,addCandidate}=await import('../banc-r8f2-stockage/storage.mjs');
  const {openDB:openFits,append}=await import('../banc-r9k-storage/store.mjs');
  const {crc32}=await import('../banc-r8b-sources/zip.mjs');
  const start=Math.floor((Date.now()-631065600000-(/r11[jkmpr]/.test(location.pathname)?20:70)*86400000)/1000),raw=new Uint8Array(qualifiedFixture({start})),second=new Blob([qualifiedFixture({start:start+864000})]),d=await describe(raw);
  if(!d.reviewKey||d.kind!=='road')throw Error('Fixture FIT non qualifiée');
  const settings=[{id:'profile',value:{rest:50,threshold:150,max:180}}],json=new Blob([JSON.stringify({format:'CycloCoach',version:1,rides:[],settings})]);
  const name=new TextEncoder().encode('fixture.fit'),l=30+name.length+raw.length,c=46+name.length,z=new Uint8Array(l+c+22),v=new DataView(z.buffer),s16=(p,x)=>v.setUint16(p,x,true),s32=(p,x)=>v.setUint32(p,x,true),crc=crc32(raw);
  s32(0,0x04034b50);s16(4,20);s32(14,crc);s32(18,raw.length);s32(22,raw.length);s16(26,name.length);z.set(name,30);z.set(raw,30+name.length);
  s32(l,0x02014b50);s16(l+4,20);s16(l+6,20);s32(l+16,crc);s32(l+20,raw.length);s32(l+24,raw.length);s16(l+28,name.length);z.set(name,l+46);s32(l+c,0x06054b50);s16(l+c+8,1);s16(l+c+10,1);s32(l+c+12,c);s32(l+c+16,l);
  const manifest={schema:'R8F-private-manifest-v1',activities:[{id:d.id,kind:d.kind,primary:{source:'coros',id:d.id},alternate:null,proof:'coros-only',reviewKey:d.reviewKey}],plan:{schema:'R8D-migration-plan-v1',planReviewable:true,reservations:0,overlappingEntries:0,unqualifiedIntervals:0,legacyOnly:0,plannedActivityEntries:1,typeCounts:{road:1,indoor:0,virtual:0,unknown:0},legacyFiles:0,corosFiles:1,paired:0,originalFilesRepresented:1,legacyIdsPreserved:0,additionalCoros:1},settingsAudit:auditSettings(settings)};
  const bundle=await seal(json,new Blob([z]),manifest),db=await openDB();try{await addCandidate(db,bundle)}finally{db.close()}
  const fits=await openFits(undefined,{create:true});try{await append(fits,bundle,[second])}finally{fits.close()}
 });
 if(['banc-central-r11h','banc-central-r11j','banc-central-r11k','banc-central-r11m','banc-central-r11p','banc-central-r11r'].includes(folder)){
  await p.evaluate(async()=>{
   const {normalizeMetadata}=await import('../banc-r11a-recherche/research.mjs');
   const {openLibrary,storePage}=await import('../banc-r11a-recherche/library.mjs');
   const at=Date.now(),page={...normalizeMetadata({hitCount:1,resultList:{result:[{source:'MED',id:'123456',title:'Bibliographic fixture only',pubYear:'2017'}]}},new Date(at).getUTCFullYear()),topic:'cadence',personalDataIncludedInQuery:false};
   const db=await openLibrary();try{await storePage(db,{page,fetchedAt:at,expectedRevision:0,explicit:true})}finally{db.close()}
  });
 }
 await populated.setOffline(true);
 await p.waitForFunction(()=>document.querySelector('#result')?.textContent.includes('Historique vérifié : 2 activités.'),undefined,{timeout:240000});
 await p.locator('#calendarPanel').evaluate(e=>e.open=true);await p.locator('#allDays').click();await p.locator('#confirmDays').click();
 await p.waitForFunction(()=>document.querySelector('#result')?.textContent.includes('42 journées confirmées.'),undefined,{timeout:30000});
 await p.locator('details').filter({hasText:'Mémoire des observations du coach'}).evaluate(e=>e.open=true);
 const trialDate=await p.locator('#trialDate').getAttribute('max');assert.ok(trialDate);
 await p.locator('#trialDate').fill(trialDate);await p.locator('#trialAction').selectOption('cadence-conditions');await p.locator('#trialGoal').selectOption('cadence');await p.locator('#trialEnvironment').selectOption('road');await p.locator('#trialTerrain').selectOption('grade-5-6');await p.locator('#trialOutcome').selectOption('unchanged');await p.locator('#trialQuality').selectOption('comparable');await p.locator('#trialAdd').click();
 await p.waitForFunction(()=>document.querySelector('#memoryStatus')?.textContent.includes('enregistrée et relue'),undefined,{timeout:30000});
 async function preview(){for(const [k,v] of [['fatigue','low'],['legs','fresh'],['sleep','good'],['stress','low'],['health','usual'],['goal','cadence'],['environment','road'],['weather','safe'],['terrain','grade-5-6']])await p.locator('#'+k).selectOption(v);await p.locator('#currentFeel').check();await p.locator('#coachPreview').click();await p.waitForFunction(()=>document.querySelector('#coachResult')?.textContent.includes('Pistes issues de la mémoire'),undefined,{timeout:30000});return p.locator('#coachResult').textContent()}
 if(['banc-central-r11p','banc-central-r11r'].includes(folder)){
 const blocked=await preview();assert.ok(blocked.includes('jour non renseigné dans tes disponibilités'));
 const today=await p.evaluate(()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()));
 await p.locator('#availabilityDays input[value="'+today+'"]').check();
 await p.locator('#saveAvailability').click();await p.waitForFunction(()=>document.querySelector('#availabilityStatus').textContent.includes('enregistrées et relues'));
 }
 const before=await preview();if(['banc-central-r11m','banc-central-r11p','banc-central-r11r'].includes(folder)){assert.ok(before.includes('Scénario de durée expérimental')&&before.includes('Aucune durée de roulage calculée.'));const dp=p.waitForEvent('download');await p.locator('#export').click();const d=JSON.parse(await readFile(await(await dp).path(),'utf8'));assert.equal(d.report.durationScenarioEvaluated,true);assert.equal(d.report.durationScenarioAvailable,false);assert.equal(d.report.individualDurationPrescribed,false);assert.equal(d.report.privateDurationValuesExported,false);assert.equal(d.validationTrace.stage,'complete');}if(['banc-central-r11h','banc-central-r11j','banc-central-r11k','banc-central-r11m','banc-central-r11p','banc-central-r11r'].includes(folder)){assert.ok(before.includes('Notes documentaires')&&before.includes('26902667')&&!before.includes('Bibliographic fixture only'));assert.ok((await p.locator('#bibliography').textContent()).includes('1 référence(s) non évaluée(s)'));}assert.ok(before.includes('Absence de bénéfice à réexaminer')&&before.indexOf('Comparer la cadence et le confort')<before.indexOf('Vérifier si les écarts'));
 await p.locator('#trialSelect').selectOption({index:1});await p.locator('#trialOutcome').selectOption('improved');await p.locator('#trialCorrect').click();
 await p.waitForFunction(()=>document.querySelector('#trialSelect')?.textContent.includes('Amélioration observée')&&!document.querySelector('#trialCorrect').disabled,undefined,{timeout:30000});
 const after=await preview();assert.ok(after.includes('Résultat favorable observé')&&after.indexOf('Vérifier si les écarts')<after.indexOf('Comparer la cadence et le confort'));
 const bp=p.waitForEvent('download');await p.locator('#trialBackup').click();const bdl=await bp,bytes=await readFile(await bdl.path());const saved=JSON.parse(bytes.toString('utf8'));assert.equal(saved.schema,'R10X-solutions-backup-v1');assert.equal(JSON.parse(saved.payload).records[0].outcome,'improved');
 await p.reload();await p.waitForFunction(()=>document.querySelector('#result')?.textContent.includes('1 résultat(s) déclaré(s)'),undefined,{timeout:240000});if(['banc-central-r11p','banc-central-r11r'].includes(folder)){assert.equal(await p.locator('#availabilityDays input:checked').count(),1);if(folder==='banc-central-r11r')assert.ok((await p.locator('#planningPreview').textContent()).includes('0 créneau(x) provisoire(s)'));}
 await p.locator('details').filter({hasText:'Mémoire des observations du coach'}).evaluate(e=>e.open=true);
 await p.locator('#trialBackupFile').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:bytes});await p.locator('#trialCheckBackup').click();await p.waitForFunction(()=>document.querySelector('#memoryStatus')?.textContent.includes('Sauvegarde identique'),undefined,{timeout:30000});
 await p.locator('#trialRestore').click();await p.waitForFunction(()=>document.querySelector('#memoryStatus')?.textContent.includes('registre relu'),undefined,{timeout:30000});
 await p.locator('#trialSelect').selectOption({index:1});await p.locator('#trialRemove').click();await p.waitForFunction(()=>document.querySelector('#result')?.textContent.includes('0 résultat(s) déclaré(s)'),undefined,{timeout:30000});
 await p.locator('#trialCheckBackup').click();await p.waitForFunction(()=>document.querySelector('#memoryStatus')?.textContent.includes('mémoire existante protégée'),undefined,{timeout:30000});assert.equal(await p.locator('#trialRestore').isDisabled(),true);
 const dp=p.waitForEvent('download');await p.locator('#export').click();const result=JSON.parse(await readFile(await (await dp).path(),'utf8'));assert.equal(result.report.activities,2);assert.equal(result.report.solutionRecords,0);assert.equal(result.report.solutionRevision,3);assert.equal(result.report.solutionValuesExported,false);assert.equal(result.report.privateValuesExported,false);assert.equal(result.report.activePrescription,false);assert.ok(!JSON.stringify(result.report).includes('fixture-trial')&&!JSON.stringify(result.report).includes('cadence-conditions'));if(['banc-central-r11h','banc-central-r11j','banc-central-r11k','banc-central-r11m','banc-central-r11p','banc-central-r11r'].includes(folder)){assert.equal(result.report.documentarySources,9);if(['banc-central-r11j','banc-central-r11k','banc-central-r11m','banc-central-r11p','banc-central-r11r'].includes(folder)){assert.equal(result.report.durationReferenceRead,true);assert.equal(result.report.durationWindows,3);assert.equal(result.report.recordedDurationReferenceAvailable,false);assert.equal(result.report.privateDurationValuesExported,false);assert.equal(result.report.individualDurationPrescribed,false);assert.ok((await p.locator('#durationReference').textContent()).includes('Route : 2 séance(s), 2 date(s)'));}assert.equal(result.report.bibliographicCandidates,1);assert.equal(result.report.bibliographyUsedForDecision,false);assert.equal(result.report.bibliographicMetadataExported,false);assert.ok(!JSON.stringify(result.report).includes('123456')&&!JSON.stringify(result.report).includes('Bibliographic fixture only'));}if(['banc-central-r11k','banc-central-r11m','banc-central-r11p','banc-central-r11r'].includes(folder)){assert.equal(result.trace.rawExceptionExported,false);assert.equal(result.trace.privateValuesExported,false);}if(['banc-central-r11p','banc-central-r11r'].includes(folder)){assert.equal(result.report.availabilityRead,true);assert.equal(result.report.availableDays,1);assert.equal(result.report.unknownDays,0);assert.equal(result.report.selectionDatesExported,false);}if(folder==='banc-central-r11r'){assert.equal(result.report.planningEvaluated,true);assert.equal(result.report.plannedSlots,0);assert.equal(result.report.planningDatesExported,false);assert.equal(result.report.planningPrescribed,false);assert.ok((await p.locator('#planningPreview').textContent()).includes('0 créneau(x) provisoire(s)'));}assert.deepEqual(popErrors,[]);
 console.log('Banc central peuplé : deux FIT synthétiques, calendrier, aperçu, ajout, correction, sauvegarde, réouverture, restauration identique, suppression, refus écrasement et confidentialité conformes.');
 await populated.close();

}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
