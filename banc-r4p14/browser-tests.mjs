import {createCheckpoint} from './anchor-checkpoint.mjs';
import {openFixtureLinks} from './idb-links.mjs';
import {createDurableLinks} from '../banc-r4p12/durable-links.mjs';
import {fingerprint} from '../banc-r4p12/association.mjs';
const ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)},eq=(a,b)=>ok(JSON.stringify(a)===JSON.stringify(b));
async function rejects(fn){let no=false;try{await fn()}catch{no=true}ok(no,'Refus attendu')}
const candidate={binding:{sessionId:'fixture-session-one',fileSha256:'b'.repeat(64)},status:'confirmation-required'};
const key=await fingerprint(candidate.binding),catalog=Object.freeze({head:await fingerprint({key,candidate}),candidate:k=>k===key?structuredClone(candidate):null});
const action={type:'link',key,at:1000,reason:'Essai fictif',confirmed:true};
export async function runTests({active=()=>true,progress=()=>{},factory=globalThis.indexedDB,locks=globalThis.navigator?.locks}={}){
 const checks=[],names=[],ports=[];let count=0;
 const guard=()=>ok(active(),'Interruption');
 const check=async(n,f)=>{guard();progress(n);try{await f();guard();checks.push({name:n,ok:true})}catch(e){checks.push({name:n,ok:false,error:String(e)})}};
 const fresh=()=>{const n='cyclocoach.r4.p14.fixture.'+crypto.randomUUID();names.push(n);return n};
 const open=async(n,intent)=>{const p=await openFixtureLinks(factory,n,intent);ports.push(p);return p};
 function fault(p){let fail=null;return {read:()=>p.read(),cas:(a,b)=>{if(fail?.(b)){fail=null;return p.cas(a,b,{abort:true})}return p.cas(a,b)},fail:f=>fail=f}}
 async function setup(){guard();const rn=fresh(),an=fresh(),scope='cyclocoach.r4.p14.lock.'+rn;const exclusive=fn=>locks.request(scope,{mode:'exclusive'},fn);let rp=await open(rn,'create'),ap=await open(an,'create');const r=createDurableLinks({mode:'simulation',catalog,port:rp}),z=await r.initialize();const f={rn,an,rp,ap,exclusive,z};f.engine=()=>createCheckpoint({mode:'simulation',catalog,registryPort:f.rp,anchorPort:f.ap,exclusive});f.r=()=>createDurableLinks({mode:'simulation',catalog,port:f.rp});f.c=f.engine();await f.c.initialize(z);f.reopen=async()=>{rp.close();ap.close();rp=await open(rn,'existing');ap=await open(an,'existing');f.rp=rp;f.ap=ap;f.c=f.engine()};return f}
 try{ok(typeof locks?.request==='function','Web Locks indisponible');
 await check('Deux bases isolées et ancre initiale',async()=>{const f=await setup();eq((await f.c.readAnchor()).token,f.z);await rejects(()=>f.c.initialize(f.z));count++});
 await check('Association durable après réouverture des deux bases',async()=>{const f=await setup(),one=await f.c.append(action,f.z);await f.reopen();eq((await f.c.readAnchor()).token,one);eq((await f.r().verify(one)).links.length,1)});
 await check('Ancre périmée refusée',async()=>{const f=await setup(),one=await f.c.append(action,f.z);await rejects(()=>f.c.append(action,f.z));eq((await f.c.readAnchor()).token,one)});
 await check('Deux connexions concurrentes sous verrou commun',async()=>{const f=await setup(),rp=await open(f.rn,'existing'),ap=await open(f.an,'existing'),c=createCheckpoint({mode:'simulation',catalog,registryPort:rp,anchorPort:ap,exclusive:f.exclusive});const results=await Promise.allSettled([f.c.append(action,f.z),c.append(action,f.z)]);eq(results.filter(x=>x.status==='fulfilled').length,1);eq((await c.readAnchor()).token.revision,1)});
 await check('Annulation réelle de l’intention : registre préservé',async()=>{const f=await setup(),p=fault(f.ap);f.ap=p;f.c=f.engine();p.fail(x=>x.status==='pending');await rejects(()=>f.c.append(action,f.z));await f.reopen();eq((await f.c.readAnchor()).token,f.z);eq((await f.r().verify(f.z)).links,[])});
 await check('Annulation réelle du registre : revue de l’état avant',async()=>{const f=await setup(),p=fault(f.rp);f.rp=p;f.c=f.engine();p.fail(()=>true);await rejects(()=>f.c.append(action,f.z));await f.reopen();await rejects(()=>f.c.readAnchor());const v=await f.c.review();eq(v.match,'before');eq(await f.c.resolve(v,true),f.z)});
 await check('Annulation réelle de l’ancre finale : état après, sans faux succès',async()=>{const f=await setup(),p=fault(f.ap);f.ap=p;f.c=f.engine();p.fail(x=>x.status==='ready');await rejects(()=>f.c.append(action,f.z));await f.reopen();await rejects(()=>f.c.readAnchor());const v=await f.c.review();eq(v.match,'after');await rejects(()=>f.c.resolve(v,false));const one=await f.c.resolve(v,true);eq((await f.r().verify(one)).links.length,1);await f.reopen();eq((await f.c.readAnchor()).token,one)});
 await check('Altération brute : aucune adoption d’état inconnu',async()=>{const f=await setup(),p=fault(f.ap);f.ap=p;f.c=f.engine();p.fail(x=>x.status==='ready');await rejects(()=>f.c.append(action,f.z));await f.reopen();const s=await f.rp.read();ok(await f.rp.cas(s,{...s,seal:'f'.repeat(64)}));const v=await f.c.review();eq(v.match,'neither');await rejects(()=>f.c.resolve(v,true));await rejects(()=>f.c.readAnchor())});
 await check('Revue altérée et réutilisation refusées',async()=>{const f=await setup(),p=fault(f.rp);f.rp=p;f.c=f.engine();p.fail(()=>true);await rejects(()=>f.c.append(action,f.z));await f.reopen();const v=await f.c.review();await rejects(()=>f.c.resolve({...v,match:'after'},true));await f.c.resolve(v,true);await rejects(()=>f.c.resolve(v,true))});
 await check('Écriture hors coordinateur détectée',async()=>{const f=await setup();await f.r().append(action,f.z);await rejects(()=>f.c.readAnchor());await rejects(()=>f.c.review())});
 await check('Confirmation manquante : aucune intention',async()=>{const f=await setup();await rejects(()=>f.c.append({...action,confirmed:false},f.z));eq((await f.c.readAnchor()).token,f.z)});
 await check('Noms réels interdits et aucune suppression automatique',async()=>{await rejects(()=>open('cyclocoach.real','existing'));ok(count===1)});
 }catch(e){checks.push({name:'Exécution globale',ok:false,error:String(e)})}finally{for(const p of ports)try{p.close()}catch{}}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length,expected:12,fixtureCount:names.length,cleanup:'Bases fictives conservées ; aucune suppression automatique.'};
}
