import {createDurableLinks} from './durable-links.mjs';
import {openFixtureLinks} from './idb-links.mjs';
import {fingerprint} from './association.mjs';
const ok=(x,m='Assertion non satisfaite')=>{if(!x)throw Error(m)},eq=(a,b)=>ok(JSON.stringify(a)===JSON.stringify(b));
async function rejects(fn){let rejected=false;try{await fn()}catch{rejected=true}ok(rejected,'Refus attendu')}
// Deliberately reduced trusted fixture catalogue; P2 and FIT parsing tested separately.
const candidate={binding:{sessionId:'fixture-session-one',fileSha256:'b'.repeat(64)},status:'confirmation-required'};
const key=await fingerprint(candidate.binding),catalog=Object.freeze({head:await fingerprint({key,candidate}),candidate:k=>k===key?structuredClone(candidate):null});
const action=(type='link',at=1000)=>({type,key,at,reason:'Essai fictif',confirmed:true});
export async function runTests({active=()=>true,progress=()=>{},factory=globalThis.indexedDB}={}){
 const checks=[],names=[],ports=[];let name,port,second,r,zero,one,two,baseline;
 const guard=()=>ok(active(),'Interruption');
 const check=async(n,f)=>{guard();progress(n);try{await f();guard();checks.push({name:n,ok:true})}catch(e){checks.push({name:n,ok:false,error:String(e)})}};
 const fresh=()=>{const n='cyclocoach.r4.p12.fixture.'+crypto.randomUUID();names.push(n);return n};
 const open=async(n,intent)=>{const p=await openFixtureLinks(factory,n,intent);ports.push(p);return p};
 const engine=p=>createDurableLinks({mode:'simulation',catalog,port:p});
 try{
 await check('Création exclusive et registre initial',async()=>{name=fresh();port=await open(name,'create');r=engine(port);zero=await r.initialize();eq(zero.revision,0);eq((await r.verify(zero)).links,[])});
 await check('Collision avec la base existante : refus sans écrasement',async()=>{await rejects(()=>open(name,'create'));eq((await r.verify(zero)).links,[])});
 await check('Ouverture absente : aucune création',async()=>{const n=fresh();await rejects(()=>open(n,'existing'));const p=await open(n,'create');p.close()});
 await check('Association confirmée et persistance après réouverture',async()=>{one=await r.append(action(),zero);port.close();port=await open(name,'existing');r=engine(port);eq((await r.verify(one)).links.length,1);eq(one.revision,1)});
 await check('Ancre ancienne et confirmation manquante refusées',async()=>{await rejects(()=>r.verify(zero));await rejects(()=>r.append(action('revoke',2000),zero));await rejects(()=>r.append({...action('revoke',2000),confirmed:false},one));eq((await r.verify(one)).links.length,1)});
 await check('Annulation transactionnelle réelle : historique intact',async()=>{baseline=await port.read();await rejects(()=>r.append(action('revoke',2000),one,{abort:true}));port.close();port=await open(name,'existing');r=engine(port);eq(await port.read(),baseline);eq((await r.verify(one)).links.length,1)});
 await check('Deux connexions : une seule révocation concurrente',async()=>{second=await open(name,'existing');const rr=engine(second),results=await Promise.allSettled([r.append(action('revoke',2000),one),rr.append(action('revoke',2000),one)]);eq(results.filter(x=>x.status==='fulfilled').length,1);two=results.find(x=>x.status==='fulfilled').value;eq(two.revision,2);eq((await rr.verify(two)).archive.events.length,2);eq((await r.verify(two)).links.length,0);second.close()});
 await check('Réouverture finale : les confirmations et révocations sont conservées',async()=>{port.close();port=await open(name,'existing');r=engine(port);const v=await r.verify(two);eq(v.archive.events.map(e=>e.action.type),['link','revoke']);eq(v.links,[]);eq(v.officialScore,null);eq(v.learningEligible,false);eq(v.activated,false)});
 await check('Catalogue étranger refusé',async()=>{const wrong=createDurableLinks({mode:'simulation',catalog:{...catalog,head:'f'.repeat(64)},port});await rejects(()=>wrong.verify(two));eq((await r.verify(two)).token,two)});
 await check('Altération brute détectée, sans réparation automatique',async()=>{const p=await open(fresh(),'create'),e=engine(p),z=await e.initialize(),o=await e.append(action(),z),s=await p.read();const next={...s,head:'f'.repeat(64)};ok(await p.cas(s,next));await rejects(()=>e.verify(o));eq(await p.read(),next);p.close()});
 await check('Deux initialisations simultanées : une seule écriture',async()=>{const n=fresh(),p=await open(n,'create'),q=await open(n,'existing'),a=await Promise.allSettled([engine(p).initialize(),engine(q).initialize()]);eq(a.filter(x=>x.status==='fulfilled').length,1);p.close();q.close()});
 await check('Registre principal inchangé après les essais isolés',async()=>{eq((await r.verify(two)).token,two);eq((await r.verify(two)).archive.events.length,2);await rejects(()=>open('cyclocoach.real','existing'))});
 }catch(e){checks.push({name:'Exécution globale',ok:false,error:String(e)})}finally{for(const p of ports)try{p.close()}catch{}}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length,expected:12,fixtureCount:names.length,cleanup:'Bases fictives conservées ; aucune suppression automatique.'};
}
