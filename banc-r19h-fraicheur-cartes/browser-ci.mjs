import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {makeFixture,NOW} from './fixtures.mjs';
const {index}=await makeFixture();
const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,'..');
const requests=[];let fail=false,hold=null;
const server=createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost');
  if(u.pathname==='/catalogue/index.json'){
   requests.push({url:req.url,cookie:req.headers.cookie??null,referer:req.headers.referer??null});if(hold)await hold;
   res.writeHead(fail?503:200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(index));return;
  }
  const path=resolve(root,'.'+u.pathname);
  if(!path.startsWith(root+sep)||!['.mjs','.html'].includes(extname(path)))throw Error('invalid path');
  const data=await readFile(path);res.writeHead(200,{'Content-Type':extname(path)==='.mjs'?'text/javascript':'text/html','Cache-Control':'no-store'});res.end(data);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
const results=[];
const run=async(label,fn)=>{await fn();results.push(label);};
try{
 const {chromium}=await import(pathToFileURL(resolve(process.env.CYCLOCOACH_PLAYWRIGHT,'node_modules/playwright/index.mjs')).href);
 browser=await chromium.launch({headless:true});const ctx=await browser.newContext(),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(String(e.message)));
 const origin='http://127.0.0.1:'+server.address().port,url=origin+'/banc-r19h-fraicheur-cartes/browser-test.html';
 const name='cyclocoach-map-r19h-ci-'+Date.now(),mapName='cyclocoach-map-r19g-r19h-ci-'+Date.now();
 const init=async page=>{await page.goto(url);await page.evaluate(async({name,mapName,NOW})=>{
  const {openCheckStore}=await import('./store.mjs'),{makeChecker,classify}=await import('./freshness.mjs'),{openBundleCatalog}=await import('../banc-r19g-import-catalogue/catalog.mjs');
  window.store=await openCheckStore(name);window.map=await openBundleCatalog(mapName);window.now=NOW;window.checker=makeChecker(location.origin+'/catalogue/index.json',window.store,{clock:()=>window.now});
  window.r19hStatus=async(online=true)=>classify(await window.checker.state(),await window.map.list(),{now:window.now,online});
 },{name,mapName,NOW});};
 await init(p);
 await run('real R19G fixture installed',async()=>{const r=await p.evaluate(async()=>{const {fixtureBundle}=await import('../banc-r19g-import-catalogue/fixtures.mjs');return window.map.installBundle(await fixtureBundle());});assert.equal(r.installedOrReplaced,2);});
 await run('no HTTP without explicit consent or network',async()=>{const a=await p.evaluate(()=>window.checker.check({online:true})),b=await p.evaluate(()=>window.checker.check({consent:true}));assert.equal(a.outcome,'consent-required');assert.equal(b.outcome,'offline');assert.equal(requests.length,0);});
 await run('actual fetch omits cookie/referrer and detects full group',async()=>{await ctx.addCookies([{name:'test-cookie',value:'synthetic',url:origin}]);const r=await p.evaluate(()=>window.checker.check({consent:true,online:true}));assert.equal(r.outcome,'success');assert.equal(requests.length,1);assert.deepEqual(requests[0],{url:'/catalogue/index.json',cookie:null,referer:null});const s=await p.evaluate(()=>window.r19hStatus());assert.equal(s.groups[0].updateReady,true);assert.equal(s.zones[0].status,'update-available');assert.equal(s.downloadPerformed,false);});
 await run('notification state survives real IndexedDB reopen',async()=>{await p.evaluate(()=>{window.store.close();window.map.close();});await init(p);const s=await p.evaluate(()=>window.r19hStatus());assert.equal(s.groups[0].updateReady,true);assert.equal(s.lastSuccess,NOW);});
 await run('automatic checks throttled after reopen',async()=>{const r=await p.evaluate(()=>window.checker.check({consent:true,online:true}));assert.equal(r.outcome,'throttled');assert.equal(requests.length,1);});
 await run('actual offline context preserves local map and no live status',async()=>{await ctx.setOffline(true);try{const r=await p.evaluate(()=>window.checker.check({consent:true,online:false}));assert.equal(r.outcome,'offline');const s=await p.evaluate(()=>window.r19hStatus(false));assert.equal(s.groups[0].updateReady,false);assert.equal(s.zones[0].status,'verification-unavailable');const m=await p.evaluate(async()=>{const l=await window.map.acquire(['zone-a','zone-b']);const n=l.graph.edges.length;await l.release();return n;});assert.equal(m,4);}finally{await ctx.setOffline(false);}assert.equal(requests.length,1);});
 await run('actual HTTP error preserves previous result, no fresh update state',async()=>{fail=true;const r=await p.evaluate(()=>window.checker.check({consent:true,online:true,manual:true}));fail=false;assert.equal(r.outcome,'error');assert.equal(r.state.lastSuccess,NOW);assert.equal((await p.evaluate(()=>window.r19hStatus())).recent,false);});
 await run('real two-tab exclusion for simultaneous checks',async()=>{
  const peer=await ctx.newPage();await init(peer);let release;hold=new Promise(r=>release=r);
  try{
   const count=requests.length;
   await p.evaluate(()=>{window.pending=window.checker.check({consent:true,online:true,manual:true});});
   const deadline=Date.now()+5000;while(requests.length===count&&Date.now()<deadline)await new Promise(r=>setTimeout(r,20));assert.equal(requests.length,count+1);
   const r=await peer.evaluate(()=>window.checker.check({consent:true,online:true,manual:true}));assert.equal(r.outcome,'check-in-progress');assert.equal(requests.length,count+1);
   release();hold=null;assert.equal((await p.evaluate(()=>window.pending)).outcome,'success');assert.equal((await peer.evaluate(()=>window.r19hStatus())).groups[0].updateReady,true);
  }finally{release();hold=null;await peer.evaluate(()=>{window.store.close();window.map.close();});await peer.close();}
 });
 await run('freshness checks never modified the two installed cards',async()=>{const r=await p.evaluate(()=>window.map.list());assert.equal(r.length,2);assert.ok(r.every(m=>m.snapshot==='2026-12-01T00:00:00Z'));});
 await p.evaluate(()=>{window.store.close();window.map.close();});assert.deepEqual(errors,[]);assert.equal(results.length,9);console.log(JSON.stringify({total:results.length,passed:results.length,results,actualHTTPRequests:requests.length,realMapsDownloaded:false,routingAuthorized:false}));
 await ctx.close();
}finally{await browser?.close();await new Promise(r=>server.close(r));}
