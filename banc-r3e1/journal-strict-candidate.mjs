import {openStrict} from './idb-open-strict.mjs';
import {transition} from '../banc-r3c6/recovery.mjs';
const allowed=n=>typeof n==='string'&&/^cyclocoach\.r3c6\.journal\.[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(n);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
function validate(x){if(x===null)return;if(x?.schema!==1||!uuid.test(x.id)||x.docName!=='cyclocoach.a21.test.r3c6-'+x.id||x.blockName!=='cyclocoach.r3c6.test.'+x.id||!['pending','ready','quarantined'].includes(x.status)||x.status==='ready'&&(!/^[a-f0-9]{64}$/.test(x.proof?.digest)||!Array.isArray(x.proof?.manifest))||x.status!=='ready'&&x.proof!==null)(()=>{throw Error('Journal incompatible')})();}
export async function openStrictJournal(factory,name,intent){const db=await openStrict(factory,name,{intent,allowed,stores:['journal']});db.onversionchange=()=>db.close();
 function tx(write,fn){return new Promise((ok,no)=>{let t,error,out;try{t=db.transaction('journal',write?'readwrite':'readonly');const s=t.objectStore('journal'),r=s.get('state');t.oncomplete=()=>ok(out);t.onabort=()=>no(error??t.error??Error('Transaction annulée'));t.onerror=()=>{};r.onsuccess=()=>{try{out=fn(r.result??null,s,t)}catch(e){error=e;t.abort()}}}catch(e){try{t?.abort()}catch{}no(e)}})}
 return Object.freeze({name,close:()=>db.close(),read:()=>tx(false,s=>{validate(s);return s}),cas:(before,next,abort=false)=>tx(true,(s,store,t)=>{store.put(transition(s,before,next),'state');if(abort)t.abort();return true})});
}