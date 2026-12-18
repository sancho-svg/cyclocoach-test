// R21N: real browser / dummy state only. No account or internet.
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
const permitted=new Set(['/journal-session.mjs','/session.mjs','/journal-fictif-idb.mjs','/journal-test.html','/journal-test.mjs']);
const server=createServer(async(req,res)=>{
 if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>R21N fixture</title>');return}
 if(!permitted.has(req.url)){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':req.url.endsWith('.html')?'text/html':'text/javascript'});
 res.end(await readFile(new URL('.'+req.url,import.meta.url)));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const directory=await mkdtemp(join(tmpdir(),'cc-r21n-'));
const day=86400000;
let ctx;
const start=async()=>{
 ctx=await chromium.launchPersistentContext(directory,{headless:true,...(process.env.CYCLOCOACH_CHROMIUM?{executablePath:process.env.CYCLOCOACH_CHROMIUM}:{})});
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort());
 const p=ctx.pages()[0]??await ctx.newPage();await p.goto(url);return p;
};
const setup=async p=>p.evaluate(async()=>{
 const {journal}=await import('/journal-session.mjs');
 const {fixtureAdapter}=await import('/journal-fictif-idb.mjs');
 const j=journal(fixtureAdapter()),day=86400000;
 const a=await j.step({type:'CONNECT',optIn:true,isolated:true,protectedStore:true,online:true},0);
 const b=await j.step({type:'GRANTED',generation:a.state.generation,eu:true,scopeVerified:true,limitedToReads:true,committed:true,accessUntil:30*day,refreshUntil:180*day},0);
 return [a.action,b.action];
});
try{
 let p=await start();assert.deepEqual(await setup(p),['LOGIN','READY']);
 assert.equal(await p.evaluate(async()=>{
  const {journal}=await import('/journal-session.mjs'),{fixtureAdapter}=await import('/journal-fictif-idb.mjs');
  return (await journal(fixtureAdapter()).step({type:'OPEN',online:true},30*86400000)).action;
 }),'ROTATE');
 await ctx.close();ctx=null;
 p=await start();
 const result=await p.evaluate(async()=>{
  const {journal}=await import('/journal-session.mjs'),{fixtureAdapter}=await import('/journal-fictif-idb.mjs');
  const j=journal(fixtureAdapter()),t=30*86400000+1;
  return [(await j.recover(t)).action,(await j.step({type:'OPEN',online:true},t)).action];
 });
 assert.deepEqual(result,['REVIEW','REVIEW']);
 console.log('RESULT-UI R21N persistent Chromium close/reopen during rotation: no replay OK');
 // Reset ONLY the dedicated fictional DB, never sports data.
 await p.evaluate(async()=>{const {DB}=await import('/journal-fictif-idb.mjs');await new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(DB);r.onsuccess=ok;r.onerror=r.onblocked=no})});
 assert.deepEqual(await setup(p),['LOGIN','READY']);
 const q=await ctx.newPage();await q.goto(url);
 const run=page=>page.evaluate(async()=>{
  const {journal}=await import('/journal-session.mjs'),{fixtureAdapter}=await import('/journal-fictif-idb.mjs');
  const j=journal(fixtureAdapter()),day=86400000;let count=0;
  const r=await j.simulateOpen({type:'OPEN',online:true},()=>30*day,async(action,generation)=>{
   if(action==='ROTATE'){count++;await new Promise(r=>setTimeout(r,150));return {type:'ROTATED',generation,eu:true,scopeVerified:true,limitedToReads:true,committed:true,replaced:true,accessUntil:60*day,refreshUntil:210*day}}
   return {type:'DONE',generation};
  });
  return {count,action:r.action};
 });
 const race=await Promise.all([run(p),run(q)]);
 assert.equal(race.reduce((a,b)=>a+b.count,0),1);assert.deepEqual(race.map(r=>r.action).sort(),['COMPLETE','READY']);
 assert.equal(await p.evaluate(async()=>{const {fixtureAdapter}=await import('/journal-fictif-idb.mjs');return (await fixtureAdapter().read()).state.phase}),'ready');
 console.log('RESULT-UI R21N actual two-tab IndexedDB/Web Locks: one rotation OK');
 await q.close();
 await p.goto(url+'/journal-test.html');
 await p.getByRole('button',{name:'Préparer le test'}).click();
 await p.getByRole('heading',{name:'Ferme Chrome maintenant'}).waitFor();
 assert.equal(await p.locator('button:enabled').count(),0);
 await ctx.close();ctx=null;
 p=await start();await p.goto(url+'/journal-test.html');
 await p.getByRole('button',{name:'Vérifier la reprise'}).click();
 await p.getByText('R21N · SIM · REPRISE-OK · ANCIEN-ACCES-BLOQUE · EFFACE').waitFor();
 assert.equal(await p.locator('button:enabled').count(),1);
 assert.equal(await p.evaluate(async()=>(await indexedDB.databases()).length),0);
 await p.setViewportSize({width:320,height:680});
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('RESULT-UI R21N guided phone flow, full browser reopen, cleanup OK');
}finally{
 await ctx?.close();server.close();await rm(directory,{recursive:true,force:true});
}
