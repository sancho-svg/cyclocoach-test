// R4-P14 simulation: separate checkpoint port, serialized via a shared exclusive lock.
// A checkpoint is not a signature. No automatic adoption or repair of unexplained state.
import {createDurableLinks} from '../banc-r4p12/durable-links.mjs';
import {fingerprint} from '../banc-r4p12/association.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const clone=structuredClone, same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===k.slice().sort().join(',');
const token=x=>exact(x,['revision','head','seal'])&&Number.isSafeInteger(x.revision)&&x.revision>=0&&hash(x.head)&&hash(x.seal);
export function createCheckpoint({mode,catalog,registryPort,anchorPort,exclusive}){
 check(mode==='simulation'&&hash(catalog?.head)&&registryPort!==anchorPort&&typeof exclusive==='function'&&[registryPort,anchorPort].every(p=>typeof p?.read==='function'&&typeof p?.cas==='function'),'Deux ports fictifs et verrou commun requis');
 const r=createDurableLinks({mode,catalog,port:registryPort});
 const ready=t=>({schema:'R4-P14-v1',catalogHead:catalog.head,status:'ready',token:t});
 function valid(s){check(s?.schema==='R4-P14-v1'&&s.catalogHead===catalog.head,'Ancre absente ou étrangère');if(s.status==='ready')check(exact(s,['schema','catalogHead','status','token'])&&token(s.token),'Ancre invalide');else check(s.status==='pending'&&exact(s,['schema','catalogHead','status','before','after','actionHash'])&&token(s.before)&&token(s.after)&&s.after.revision===s.before.revision+1&&hash(s.actionHash),'Intention invalide');return s}
 const read=async()=>valid(await anchorPort.read());
 async function set(a,b){check(await anchorPort.cas(a,b)===true,'Écriture ancre non confirmée')}
 async function initialize(expected){const t=clone(expected);return exclusive(async()=>{check(token(t)&&t.revision===0&&await anchorPort.read()===null,'Initialisation indépendante refusée');await r.verify(t);await set(null,ready(t));return clone(t)})}
 async function readAnchor(){return exclusive(async()=>{const a=await read();check(a.status==='ready','Intention en attente : analyse interdite');await r.verify(a.token);return {catalogHead:catalog.head,token:clone(a.token)}})}
 async function append(action,expected){const a=clone(action),t=clone(expected);return exclusive(async()=>{
  const old=await read();check(old.status==='ready'&&same(old.token,t),'Ancre périmée ou intention en attente');await r.verify(t);
  let snapshot=clone(await registryPort.read());const shadow={read:async()=>clone(snapshot),cas:async(a,b)=>{if(!same(a,snapshot))return false;snapshot=clone(b);return true}};
  const next=await createDurableLinks({mode,catalog,port:shadow}).append(a,t);
  const pending={schema:'R4-P14-v1',catalogHead:catalog.head,status:'pending',before:t,after:next,actionHash:await fingerprint(a)};
  await set(old,pending);const actual=await r.append(a,t);check(same(actual,next),'État enregistré divergent');await r.verify(next);await set(pending,ready(next));return clone(next);
 })}
 async function review(){return exclusive(async()=>{const a=await read();check(a.status==='pending','Aucune intention à examiner');let match='neither';for(const [k,t] of [['before',a.before],['after',a.after]])try{await r.verify(t);match=k}catch{}const body={schema:'R4-P14-review-v1',mode,checkpoint:a,match,automaticRecovery:false};return {...body,reviewHash:await fingerprint(body)}})}
 async function resolve(reviewed,confirmed){const v=clone(reviewed);return exclusive(async()=>{check(confirmed===true&&v?.match&&['before','after'].includes(v.match),'Confirmation explicite et état connu requis');const a=await read();check(a.status==='pending'&&same(a,v.checkpoint),'Intention changée');const body={schema:'R4-P14-review-v1',mode,checkpoint:a,match:v.match,automaticRecovery:false};check(same({...body,reviewHash:await fingerprint(body)},v),'Revue altérée');const t=a[v.match];await r.verify(t);await set(a,ready(t));return clone(t)})}
 return Object.freeze({initialize,readAnchor,append,review,resolve});
}
