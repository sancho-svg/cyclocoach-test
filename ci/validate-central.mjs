// Validation CI en environnement vierge. Aucune donnée personnelle.
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const base=resolve(root,'banc-central');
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
assert.ok(entry&&/^[\w.-]+\.mjs$/.test(entry),'Entrée inconnue');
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
 const url='http://127.0.0.1:'+server.address().port+'/banc-central/';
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
 assert.deepEqual(errors,[],'Erreur JavaScript non capturée');
 console.log('Contrôles du banc : '+expected+'/'+expected+' ; historique réel absent, refus attendu.');
 await page.reload();
 await page.waitForFunction(n=>document.querySelector('#cache')?.textContent.includes(n+'/'+n+' ressources vérifiées. Banc prêt.'),paths.length,{timeout:180000});
 assert.equal(await page.evaluate(()=>navigator.onLine),false);
 console.log('Réouverture hors connexion : conforme.');
 await context.close();
}finally{await browser?.close();await new Promise(ok=>server.close(ok))}
