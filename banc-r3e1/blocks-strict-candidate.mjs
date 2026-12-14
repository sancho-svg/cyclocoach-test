import {openStrict} from './idb-open-strict.mjs';
// R3-A : uniquement les nouvelles bases de test à nom unique, aucune migration.
import {emptyHead,blockKey} from '../banc-r3c6/blocks.mjs';
const allowed=n=>typeof n==='string'&&/^cyclocoach\.r3c6\.test\.[a-zA-Z0-9-]{1,80}$/.test(n);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=m=>{throw Error(m)};
export async function openStrictBlocks(factory,name,intent){const scoped=n=>typeof n==='string'&&/^cyclocoach\.r3c6\.test\.[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(n);const db=await openStrict(factory,name,{intent,allowed:scoped,stores:['heads','blocks']});let closed=false;
 const close=()=>{closed=true;db.close();};db.onversionchange=close;
 function transact(write,fn){if(closed)return Promise.reject(Error('Base fermée'));return new Promise((ok,no)=>{let t,error,out;try{t=db.transaction(['heads','blocks'],write?'readwrite':'readonly');const s=t.objectStore('heads'),b=t.objectStore('blocks');t.oncomplete=()=>ok(out);t.onabort=()=>no(error??t.error??Error('Transaction annulée'));t.onerror=()=>{};const end=v=>out=v,guard=f=>()=>{try{f()}catch(e){error=e;t.abort();}};fn(s,b,guard,end,t);}catch(e){try{t?.abort();}catch{}no(e);}});}
 const read=(store,key)=>transact(false,(s,b,g,end)=>{const r=(store==='head'?s:b).get(key);r.onsuccess=g(()=>end(r.result??null));});
 const head=s=>read('head',s),block=k=>read('block',k);
 function append(expected,next,record,abort){return transact(true,(s,b,g,end,t)=>{const r=s.get(expected.series),key=blockKey(expected.series,record.index);r.onsuccess=g(()=>{const actual=r.result??emptyHead(expected.series,expected.kind);if(same(actual,expected)){b.add(record,key);s.put(next,expected.series);end({status:'added',head:next});if(abort)t.abort();return;}const q=b.get(key);q.onsuccess=g(()=>{if(actual.mode==='simulation'&&actual.kind===expected.kind&&actual.count>record.index&&q.result?.digest===record.digest&&!abort){end({status:'duplicate',head:actual});return;}fail('Génération périmée ou bloc divergent');});});});}
 function seal(expected,next,abort){return transact(true,(s,b,g,end,t)=>{const r=s.get(expected.series);r.onsuccess=g(()=>{if(!same(r.result,expected))fail('Génération périmée');s.put(next,expected.series);end(next);if(abort)t.abort();});});}
 // Capture heads and blocks in ONE readonly IndexedDB transaction. Bounded prototype.
 function snapshot(){return transact(false,(s,b,g,end)=>{const heads=[],blocks=[];let pending=2,bytes=0;const done=()=>{if(--pending===0)end({heads,blocks});};const scan=(store,out,limit,check)=>{const r=store.openCursor();r.onsuccess=g(()=>{const c=r.result;if(!c){done();return;}if(out.length>=limit)fail('Plafond catalogue');check(c.value);out.push([c.key,c.value]);c.continue();});};scan(s,heads,128,()=>{});scan(b,blocks,8192,v=>{if(!(v?.payload instanceof Uint8Array)||v.payload.length>262144)fail('Bloc invalide');bytes+=v.payload.length;if(bytes>20*1024*1024)fail('Plafond octets catalogue');});});}
 return Object.freeze({name,head,block,append,seal,snapshot,close});}
