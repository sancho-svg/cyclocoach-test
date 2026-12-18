// Disposable Chromium profile, loopback only, no real data or provider calls.
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
const permitted=new Set(['/sync-store.mjs','/sync-fictif-idb.mjs','/sync-window.mjs','/sync-scan.mjs','/semaine.mjs']);
const server=createServer(async(req,res)=>{
 if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>R21P fixture</title>');return}
 if(!permitted.has(req.url)){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':'text/javascript'});res.end(await readFile(new URL('.'+req.url,import.meta.url)));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const dir=await mkdtemp(join(tmpdir(),'cc-r21p-'));let ctx;
async function start(){
 ctx=await chromium.launchPersistentContext(dir,{headless:true,...(process.env.CYCLOCOACH_CHROMIUM?{executablePath:process.env.CYCLOCOACH_CHROMIUM}:{})});
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort());
 const p=ctx.pages()[0]??await ctx.newPage();await p.goto(url);return p;
}
async function call(p,action){
 return p.evaluate(async(action)=>{
  const {syncStore}=await import('/sync-store.mjs'),{fixtureAdapter}=await import('/sync-fictif-idb.mjs');
  const s=syncStore(fixtureAdapter()),now=Date.parse('2026-12-18T12:00Z');
  const response={content:[{type:'text',text:'Sport records (1 record)\n1. LabelId: 7 | SportType: 200\nstartTimestamp=1797501600 | endTimestamp=1797505200'}]};
  if(action==='init')return s.initialize();
  if(action==='snapshot')return s.snapshot();
  if(action==='scan')return s.scan(now,true,async()=>{await new Promise(r=>setTimeout(r,80));return response});
  if(action==='interrupt')return s.scan(now+86400000,true,async()=>{window.entered=true;await new Promise(()=>{});return response});
  throw Error('action');
 },action);
}
try{
 let p=await start();assert.equal((await call(p,'snapshot')).status,'MISSING');
 assert.equal((await call(p,'init')).status,'SAVED');
 const q=await ctx.newPage();await q.goto(url);
 const race=await Promise.all([call(p,'scan'),call(q,'scan')]);
 assert.deepEqual(race.map(r=>r.status).sort(),['SAVED','UNCHANGED']);
 const snapshot=await call(p,'snapshot');
 assert.equal(snapshot.record.state.queue.length,1);assert.equal(snapshot.record.state.covered,'2026-12-18');
 await q.close();
 const pending=call(p,'interrupt').catch(()=>null);
 await p.waitForFunction(()=>window.entered===true);
 await ctx.close();ctx=null;await pending;
 p=await start();assert.deepEqual(await call(p,'snapshot'),snapshot);
 console.log('RESULT-UI R21P two tabs and full browser close during scan: atomic cursor+queue unchanged OK');
 const {status,revision}=await p.evaluate(async()=>{
  const {syncStore}=await import('/sync-store.mjs'),{fixtureAdapter}=await import('/sync-fictif-idb.mjs');
  const s=syncStore(fixtureAdapter()),{record:r}=await s.snapshot();
  return s.acknowledge(r.revision,r.state.queue[0].row,{fitCRC:true,sha256Verified:true,originalReadback:true,identityVerified:true});
 });
 assert.equal(status,'SAVED');assert.equal(revision,snapshot.record.revision+1);
 await ctx.close();ctx=null;p=await start();
 const r=await call(p,'snapshot');assert.equal(r.record.state.queue[0].phase,'verified');
 console.log('RESULT-UI R21P verified fictitious acknowledgment persists after restart OK');
}finally{await ctx?.close();server.close();await rm(dir,{recursive:true,force:true})}
