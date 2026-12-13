// R3C9: connect discovery and recovery only for explicitly owned fictitious journals.
import {discover,productionScope,classify} from '../banc-r3c8/discovery.mjs';
import {recoverTracked,transition} from '../banc-r3c6/recovery.mjs';
const fail=m=>{throw Error(m)},uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export async function startup({plans,inventory,read,openJournal,openDocument,openBlocks,locks,active=()=>true}){
 if(!Array.isArray(plans)||plans.length>16)fail('Périmètre fictif invalide');
 const owned=new Map();for(const p of plans){if(!uuid.test(p?.id)||!p.name?.startsWith(productionScope)||!uuid.test(p.name.slice(productionScope.length))||owned.has(p.name)||[...owned.values()].some(x=>x.id===p.id))fail('Plan incompatible');owned.set(p.name,{id:p.id,docName:'cyclocoach.a21.test.r3c6-'+p.id,blockName:'cyclocoach.r3c6.test.'+p.id});}
 const ensure=(n,s)=>{if(s!==null){const p=owned.get(n);if(!p||s.id!==p.id||s.docName!==p.docName||s.blockName!==p.blockName)fail('Plan non autorisé');classify(s)}return s};
 const scopedInventory=async()=>{const a=await inventory();if(!Array.isArray(a))fail('Inventaire indisponible');return a.filter(x=>owned.has(x?.name))};
 const found=await discover({scope:productionScope,inventory:scopedInventory,read:async n=>ensure(n,await read(n)),locks,active,limit:16});
 const statuses=new Map(found.results.map(r=>[r.name,r.status])),results=[];
 for(const [name,p] of [...owned].sort(([a],[b])=>a.localeCompare(b))){if(!active())fail('Interruption');let status=statuses.get(name)??'missing';let j;
  if(['needs-recovery','needs-verification'].includes(status))try{j=await openJournal(name);const journal={name,read:async()=>ensure(name,await j.read()),cas:async(a,b)=>{ensure(name,a);ensure(name,b);if(!active())fail('Interruption');return j.cas(a,b)}};
   const allowed=n=>n===p.docName||n===p.blockName;
   const exists=async n=>{if(!allowed(n))fail('Destination étrangère');const a=await inventory();return a.some(x=>x.name===n)};
   const s=await recoverTracked({journal,locks,exists,persistent:{open:n=>{if(n!==p.docName)fail('Document étranger');return openDocument(n)},read:d=>d.read(),close:d=>d.close()},openBlocks:n=>{if(n!==p.blockName)fail('Blocs étrangers');return openBlocks(n)},active});
   status=s?.status==='ready'?'verified':s?.status==='quarantined'?'quarantined':'unreadable';
  }catch{status='unreadable'}finally{j?.close()}
  if(!active())fail('Interruption');results.push({name,status});
 }
 return {results,complete:results.every(x=>['verified','quarantined','empty'].includes(x.status)),activationAllowed:false};
}
// Open only existing fixture stores; an absent store must not be recreated.
export async function existing(factory,name,stores){let db;try{db=await new Promise((ok,no)=>{const r=factory.open(name);let done=false;const reject=e=>{if(!done){done=true;no(e)}};r.onupgradeneeded=()=>r.transaction.abort();r.onblocked=()=>reject(Error('Ouverture bloquée'));r.onerror=()=>reject(r.error??Error('Ouverture refusée'));r.onsuccess=()=>{if(done){r.result.close();return}done=true;ok(r.result)}});if(db.version!==1||db.objectStoreNames.length!==stores.length||stores.some(s=>!db.objectStoreNames.contains(s)))fail('Schéma incompatible');db.onversionchange=()=>db.close();return db}catch(e){db?.close();throw e}}
function tx(db,stores,write,fn){return new Promise((ok,no)=>{let t,out,error;try{t=db.transaction(stores,write?'readwrite':'readonly');t.oncomplete=()=>ok(out);t.onabort=()=>no(error??t.error??Error('Transaction annulée'));t.onerror=()=>{};fn(t,v=>out=v,f=>()=>{try{f()}catch(e){error=e;t.abort()}})}catch(e){try{t?.abort()}catch{}no(e)}})}
export async function journalReader(factory,name){const db=await existing(factory,name,['journal']);const act=(write,fn)=>tx(db,['journal'],write,(t,end,g)=>{const s=t.objectStore('journal'),r=s.get('state');r.onsuccess=g(()=>end(fn(r.result??null,s)))});return {name,close:()=>db.close(),read:()=>act(false,s=>s),cas:(a,b)=>act(true,(s,store)=>{store.put(transition(s,a,b),'state');return true})}}
export async function documentReader(factory,name,backup){const db=await existing(factory,name,['snapshot']);return {close:()=>db.close(),async read(){const e=await tx(db,['snapshot'],false,(t,end,g)=>{const r=t.objectStore('snapshot').get('state');r.onsuccess=g(()=>end(r.result))});if(e?.schema!==1||!Number.isSafeInteger(e.generation)||e.generation<1)fail('Document incompatible');await backup.validate(e.state);return {generation:e.generation,state:e.state}}}}
export async function blocksReader(factory,name){const db=await existing(factory,name,['heads','blocks']);return {close:()=>db.close(),snapshot:()=>tx(db,['heads','blocks'],false,(t,end,g)=>{const heads=[],blocks=[];let left=2,bytes=0;for(const [store,out,max] of [['heads',heads,128],['blocks',blocks,8192]]){const r=t.objectStore(store).openCursor();r.onsuccess=g(()=>{const c=r.result;if(!c){if(--left===0)end({heads,blocks});return}if(out.length>=max)fail('Plafond');if(store==='blocks'){if(!(c.value?.payload instanceof Uint8Array)||c.value.payload.length>262144)fail('Bloc invalide');bytes+=c.value.payload.length;if(bytes>20*1024*1024)fail('Plafond')}out.push([c.key,c.value]);c.continue()})}})}}
