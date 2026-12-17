import {openCatalog} from './persistent.mjs';
import {SCHEMA,sealPack,reachable} from './package.mjs';
import {PROFILE} from './policy.mjs';
const check=(x,m)=>{if(!x)throw Error(m);};
async function refused(fn,fragment){try{await fn();}catch(e){check(String(e).includes(fragment),'unexpected: '+e);return;}throw Error('not rejected: '+fragment);}
const N=(id,lat,lon,tags={})=>({type:'node',id,lat,lon,tags});
const W=(id,nodes,surface)=>({type:'way',id,nodes,tags:{highway:'residential',surface}});
const body=(id,bbox,elements)=>({schema:SCHEMA,profile:PROFILE,id,dataset:'synthetic',snapshot:'2026-12-01T00:00:00Z',source:'Fictitious synthetic map',bbox,elements,elevations:[]});
const n1=N(1,46.5,-.5),n2=N(2,46.5,0),n3=N(3,46.5,.5);
const a=body('a',[46,-1,47,0],[n1,n2,W(101,[1,2],'asphalt')]),b=body('b',[46,0,47,1],[n2,n3,W(102,[2,3],'concrete')]);
export async function runBrowserTests(){
 const name='cyclocoach-map-fixture-'+crypto.randomUUID(),rawa=await sealPack(a),rawb=await sealPack(b),checks=[];
 const run=async(label,fn)=>{await fn();checks.push(label);};
 let c=await openCatalog(name);
 try{
  let ma,mb;
  await run('transactional install',async()=>{ma=await c.install(rawa);mb=await c.install(rawb);check((await c.list()).length===2,'list');});
  await run('persistent reopen',async()=>{c.close();c=await openCatalog(name);check((await c.list()).length===2,'reopen');});
  await run('local multizone graph',async()=>{const l=await c.acquire(['a','b']);check(reachable(l.graph,1,3)&&!l.graph.routingAuthorized,'fusion');l.release();});
  await run('zone lookup metadata',async()=>{check((await c.find([46.1,-.8,46.2,-.7]))[0].id==='a','lookup');});
  await run('invalid integrity preserves existing',async()=>{const p=JSON.parse(rawa);p.body.source='tampered';await refused(()=>c.install(JSON.stringify(p),{expectedSha:ma.sha256}),'digest-mismatch');check((await c.list()).find(m=>m.id==='a').sha256===ma.sha256,'preserved');});
  await run('quota does not replace old pack',async()=>{c.close();c=await openCatalog(name,{maxTotalBytes:1});await refused(()=>c.install(rawa,{expectedSha:ma.sha256}),'catalog-quota');check((await c.list()).length===2,'quota preserves');c.close();c=await openCatalog(name);});
  await run('read working-set limit',async()=>{c.close();c=await openCatalog(name,{maxLoadBytes:new TextEncoder().encode(rawa).length});const l=await c.acquire(['a']);l.release();await refused(()=>c.acquire(['a','b']),'working-set-limit');c.close();c=await openCatalog(name);});
  await run('active local lease blocks deletion',async()=>{const l=await c.acquire(['a']);await refused(()=>c.remove('a',{expectedSha:ma.sha256}),'pack-in-use');l.release();});
  await run('concurrent stale update rejected',async()=>{const d=await openCatalog(name);try{const newer=await sealPack({...a,snapshot:'2026-12-02T00:00:00Z'}),m=await d.install(newer,{expectedSha:ma.sha256});await refused(()=>c.install(rawa,{expectedSha:ma.sha256}),'stale-replacement');ma=await c.install(rawa,{expectedSha:m.sha256});}finally{d.close();}});
  await run('selected zone removal preserves neighbors',async()=>{await c.remove('b',{expectedSha:mb.sha256});check((await c.list()).length===1,'remove');await refused(()=>c.acquire(['b']),'missing-pack');});
  await run('corrupt persisted payload refused',async()=>{const r=indexedDB.open(name,1),db=await new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});const tx=db.transaction('payload','readwrite');tx.objectStore('payload').put({id:'a',raw:'{}'});await new Promise((res,rej)=>{tx.oncomplete=res;tx.onabort=()=>rej(tx.error);});db.close();await refused(()=>c.acquire(['a']),'invalid-pack-envelope');await c.remove('a',{expectedSha:ma.sha256});});
  return {total:checks.length,passed:checks.length,checks,routingAuthorized:false};
 }finally{c.close();await new Promise((res,rej)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=res;r.onerror=()=>rej(r.error);r.onblocked=()=>rej(Error('blocked-cleanup'));});}
}
