// R4-P14: strict fixture-only IndexedDB adapter using R3-E1's exact opener.
import {openStrict} from '../banc-r3e1/idb-open-strict.mjs';
const allowed=n=>typeof n==='string'&&/^cyclocoach\.r4\.p14\.fixture\.[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(n);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function openFixtureLinks(factory,name,intent){
 const db=await openStrict(factory,name,{intent,allowed,stores:['registry']});let closed=false;
 const close=()=>{closed=true;db.close()};db.onversionchange=close;
 function transact(write,fn){if(closed)return Promise.reject(Error('Base fermée'));return new Promise((ok,no)=>{let t,out,error;try{t=db.transaction('registry',write?'readwrite':'readonly');const s=t.objectStore('registry'),r=s.get('state');t.oncomplete=()=>ok(out);t.onabort=()=>no(error??t.error??Error('Transaction annulée'));t.onerror=()=>{};r.onsuccess=()=>{try{out=fn(r.result??null,s,t)}catch(e){error=e;t.abort()}}}catch(e){try{t?.abort()}catch{}no(e)}})}
 return Object.freeze({name,close,read:()=>transact(false,s=>s),cas:(before,next,{abort=false}={})=>{const b=structuredClone(before),n=structuredClone(next);return transact(true,(s,store,t)=>{if(!same(s,b))return false;store.put(n,'state');if(abort)t.abort();return true})}});
}
