// Runs on old origin only. All transactions readonly and upgrades aborted.
import {verify,hash} from '../banc-r8f2-stockage/storage.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {canonical} from './proof.mjs';
import {token,rootDelta} from './delta-proof.mjs';
import {toHex,validate,verifyPayload} from './patch-bundle.mjs';
const names=new Set(['cyclocoach-r8f-archives-isolated-v1','cyclocoach-r9k-independent-fits-v1','CycloCoach']);
const check=(v,m='SOURCE')=>{if(!v)throw Error(m)};
async function open(name){check(names.has(name));return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>{failed=true;r.transaction.abort();no(Error('ABSENT'))};r.onblocked=()=>{failed=true;no(Error('BLOCKED'))};r.onerror=()=>no(Error('SOURCE'));r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)}})}
async function read(name,stores,act){
 const db=await open(name);
 try{check(db.objectStoreNames.length===stores.length&&stores.every(n=>db.objectStoreNames.contains(n)));
  return await new Promise((ok,no)=>{const t=db.transaction(stores,'readonly'),rs=act(t);t.oncomplete=()=>ok(rs.map(r=>r.result));t.onabort=()=>no(Error('SOURCE'))})
 }finally{db.close()}
}
const seedRead=async()=>{const [r,c]=await read('cyclocoach-r8f-archives-isolated-v1',['archive'],t=>{const s=t.objectStore('archive');return [s.get('candidate'),s.count()]});check(r&&c===1);return r};
const fitsRead=async()=>{const [keys,values]=await read('cyclocoach-r9k-independent-fits-v1',['fits'],t=>{const s=t.objectStore('fits');return [s.getAllKeys(undefined,10002),s.getAll(undefined,10002)]});const n=keys.length-1;check(n>=1&&n<=10000&&keys[n]==='head'&&keys.slice(0,n).every((x,i)=>x===i+1));return {head:values[n],files:values.slice(0,n)}};
const rootIndex=async()=>{const [ids,settings]=await read('CycloCoach',['rides','settings'],t=>[t.objectStore('rides').getAllKeys(undefined,4001),t.objectStore('settings').getAll(undefined,100)]);check(ids.length<=4000&&settings.length<100,'ROOT');return {ids,settings}};


export async function buildPatch(){
 const seed=await seedRead();await verify(seed);const live=await fitsRead(),catalog=await buildCatalog(seed,live.files);
 check(live.files.length>=2,'SCOPE');
 const head={schema:'R9K-head-v1',base:[...sourceIdentity(seed)],catalog:[...catalog.source],count:live.files.length};
 check(canonical(head)===canonical(live.head),'SOURCE-HEAD');
 const prefix=await buildCatalog(seed,live.files.slice(0,-1)),prior=await token(prefix),target=await token(catalog);
 const doc=JSON.parse(await seed.json.text()),before=await rootIndex(),root=rootDelta(doc,before,catalog);
 check(root.extra.length===1&&root.represented===1&&root.unrepresented===0&&root.missing===0&&root.settings==='01001000000'&&!root.unknownSettings,'SCOPE');
 const id=root.extra[0],[r]=await read('CycloCoach',['rides','settings'],t=>[t.objectStore('rides').get(id)]);
 check(r?.id===id&&r.buffer instanceof ArrayBuffer&&r.buffer.byteLength>0&&r.buffer.byteLength<=16*1024*1024&&await hash(r.buffer)===id,'ROOT-INTEGRITE');
 const bytes=await live.files.at(-1).arrayBuffer(),fit={id:catalog.rows.at(-1).id,hex:toHex(bytes)};
 const changes=['availability','wellness'].map(id=>({id,before:doc.settings.find(x=>x.id===id)??null,after:before.settings.find(x=>x.id===id)??null}));
 const payload={schema:'R22K-private-delta-v1',prior,target,fit,root:{id,report:r.report??null},changes};
 const after=await rootIndex(),afterSeed=await seedRead(),afterFits=await fitsRead();await verify(afterSeed);
 check(canonical(before)===canonical(after)&&canonical(sourceIdentity(seed))===canonical(sourceIdentity(afterSeed))&&canonical(head)===canonical(afterFits.head),'SOURCE-CHANGED');
 return verifyPayload(validate(payload));
}
