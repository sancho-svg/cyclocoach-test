import {openBundleCatalog} from './catalog.mjs';
import {reachable} from '../banc-r19e-cartes-multizones/package.mjs';
import {a,b,c,fixtureBundle,fixtureFiles,checksumFiles,zipFiles} from './fixtures.mjs';
const check=(x,m)=>{if(!x)throw Error(m);};
async function refused(fn,fragment){try{await fn();}catch(e){check(String(e).includes(fragment),'unexpected: '+e);return;}throw Error('not rejected: '+fragment);}
export async function runBrowserTests(){
 const name='cyclocoach-map-r19g-fixture-'+crypto.randomUUID(),ab=await fixtureBundle(),onlyA=await fixtureBundle([a()]),onlyC=await fixtureBundle([c()]);
 const results=[];const run=async(label,fn)=>{await fn();results.push(label);};
 let cat=await openBundleCatalog(name),other=null,initial;
 const removeAll=async()=>{for(const m of await cat.list())await cat.remove(m.id,{expectedSha:m.sha256});};
 try{
  await run('atomic bundle install',async()=>{const r=await cat.installBundle(ab);check(r.transactionCommitted&&r.installedOrReplaced===2&&r.directedEdges===4,'result');initial=await cat.list();check(initial.length===2,'stored rows');});
  await run('persistent reopen and fused graph',async()=>{cat.close();cat=await openBundleCatalog(name);const l=await cat.acquire(['zone-a','zone-b']);check(reachable(l.graph,1,3)&&!l.graph.routingAuthorized,'fusion');await l.release();});
  await run('idempotence',async()=>{const r=await cat.installBundle(ab);check(r.alreadyPresent===2&&r.installedOrReplaced===0&&(await cat.list()).length===2,'idempotence');});
  await run('invalid archive never alters existing',async()=>{const invalid=(await fixtureFiles()).map(([n,s])=>[n,n==='paquets/zone-b.ccmap.json'?s.replace(/"sha256":"[0-9a-f]{64}"/,'"sha256":"'+'f'.repeat(64)+'"'):s]);await refused(()=>cat.installBundle(zipFiles([])),'répertoire invalide');const raw=zipFiles(await checksumFiles(invalid));await refused(()=>cat.installBundle(raw),'digest-mismatch');check(JSON.stringify(await cat.list())===JSON.stringify(initial),'preserved');});
  await run('stale second pack rejects entire lot',async()=>{
   await removeAll();await cat.installBundle(await fixtureBundle([b()]));
   const newer={...b(),elements:b().elements.map((e,i)=>e.type==='way'?{...e,tags:{...e.tags,surface:'asphalt'}}:e)};
   await refused(async()=>cat.installBundle(await fixtureBundle([a(),newer])),'stale-replacement');
   const ms=await cat.list();check(ms.length===1&&ms[0].id==='zone-b','no partial import');
   await removeAll();await cat.installBundle(ab);initial=await cat.list();
  });
  await run('explicit CAS replaces lot, stale CAS rejected',async()=>{
   const snapshot='2026-12-02T00:00:00Z',raw=await fixtureBundle([{...a(),snapshot},{...b(),snapshot}]),expectedShas=Object.fromEntries(initial.map(m=>[m.id,m.sha256]));
   await cat.installBundle(raw,{expectedShas});await refused(()=>cat.installBundle(ab,{expectedShas}),'stale-replacement');
   const ms=await cat.list();check(ms.every(m=>m.snapshot===snapshot),'new snapshot');await cat.installBundle(ab,{expectedShas:Object.fromEntries(ms.map(m=>[m.id,m.sha256]))});initial=await cat.list();
  });
  await run('cancel after first actual write aborts entire transaction',async()=>{
   const ac=new AbortController(),snapshot='2026-12-03T00:00:00Z',raw=await fixtureBundle([{...a(),snapshot},{...b(),snapshot}]),expectedShas=Object.fromEntries(initial.map(m=>[m.id,m.sha256]));
   let wrote=false;await refused(()=>cat.installBundle(raw,{expectedShas,signal:ac.signal,onProgress(e){if(e.phase==='transaction'&&e.done===1){wrote=true;ac.abort();}}}),'import-cancelled');
   check(wrote,'must interrupt after first write');check(JSON.stringify(await cat.list())===JSON.stringify(initial),'rollback preserves both');const l=await cat.acquire(['zone-a','zone-b']);check(reachable(l.graph,1,3),'payload rollback');await l.release();
  });
  await run('catalog quota refuses full lot without side effects',async()=>{
   cat.close();cat=await openBundleCatalog(name,{maxTotalBytes:1});await refused(()=>cat.installBundle(onlyC),'catalog-quota');check((await cat.list()).length===2,'quota keeps original');cat.close();cat=await openBundleCatalog(name);
  });
  await run('working set limit',async()=>{
   cat.close();cat=await openBundleCatalog(name,{maxLoadBytes:initial[0].bytes});const l=await cat.acquire(['zone-a']);await l.release();await refused(()=>cat.acquire(['zone-a','zone-b']),'working-set-limit');cat.close();cat=await openBundleCatalog(name);
  });
  await run('two catalog instances protect active zone and close',async()=>{
   other=await openBundleCatalog(name);const l=await cat.acquire(['zone-a']);await refused(()=>other.installBundle(onlyA),'pack-in-use');await refused(()=>other.remove('zone-a',{expectedSha:initial.find(m=>m.id==='zone-a').sha256}),'pack-in-use');await refused(async()=>cat.close(),'catalog-in-use');
   const shared=await other.acquire(['zone-a']);await shared.release();await l.release();await other.installBundle(onlyA);
  });
  await run('independent zones can be imported and removed during a shared lease',async()=>{
   const l=await cat.acquire(['zone-a']);const r=await other.installBundle(onlyC);check(r.installedOrReplaced===1,'unrelated import');const ms=await other.list();await other.remove('zone-c',{expectedSha:ms.find(m=>m.id==='zone-c').sha256});await l.release();check((await cat.list()).length===2,'other zones intact');
  });
  await run('corruption detected, idempotent verified reimport repairs payload',async()=>{
   const req=indexedDB.open(name,1),db=await new Promise((res,rej)=>{req.onsuccess=()=>res(req.result);req.onerror=()=>rej(req.error);});const tx=db.transaction('payload','readwrite');tx.objectStore('payload').put({id:'zone-a',raw:'{}'});await new Promise((res,rej)=>{tx.oncomplete=res;tx.onabort=()=>rej(tx.error);});db.close();
   await refused(()=>cat.acquire(['zone-a']),'invalid-pack-envelope');await other.installBundle(onlyA);const l=await cat.acquire(['zone-a','zone-b']);check(reachable(l.graph,1,3),'repair');await l.release();
  });
  await run('remove zone independently and missing zone refused',async()=>{await cat.remove('zone-b',{expectedSha:initial.find(m=>m.id==='zone-b').sha256});check((await cat.list()).length===1,'remove');await refused(()=>cat.acquire(['zone-b']),'missing-pack');});
  return {total:results.length,passed:results.length,results,routingAuthorized:false};
 }finally{other?.close();cat.close();await new Promise((res,rej)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=res;r.onerror=()=>rej(r.error);r.onblocked=()=>rej(Error('blocked-cleanup'));});}
}
