// R4-P18: strict isolated staging ports, fixture-only.
import {openStrict} from './idb-open-strict.mjs';
const allowed=n=>typeof n==='string'&&/^cyclocoach\.r4\.p17\.fixture\.(?:registry|anchor|journal)\.[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(n);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function openStagingPort(factory,name,intent){
 const db=await openStrict(factory,name,{intent,allowed,stores:['registry']});let closed=false;
 const close=()=>{closed=true;db.close()};db.onversionchange=close;
 function transact(write,fn){if(closed)return Promise.reject(Error('Base fermée'));return new Promise((ok,no)=>{let t,out,error;try{t=db.transaction('registry',write?'readwrite':'readonly');const s=t.objectStore('registry'),r=s.get('state');t.oncomplete=()=>ok(out);t.onabort=()=>no(error??t.error??Error('Transaction annulée'));t.onerror=()=>{};r.onsuccess=()=>{try{out=fn(r.result??null,s,t)}catch(e){error=e;t.abort()}}}catch(e){try{t?.abort()}catch{}no(e)}})}
 return Object.freeze({name,close,read:()=>transact(false,s=>s),cas:(before,next,{abort=false}={})=>{const b=structuredClone(before),n=structuredClone(next);return transact(true,(s,store,t)=>{if(!same(s,b))return false;store.put(n,'state');if(abort)t.abort();return true})}});
}

export function stagingPorts({factory,locks,id}){
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)||typeof locks?.request!=="function")throw Error("Contexte fictif requis");
 const prefix="cyclocoach.r4.p17.fixture.", names={registry:prefix+"registry."+id,anchor:prefix+"anchor."+id}, journalName=prefix+"journal."+id;
 const exclusive=fn=>locks.request(prefix+"stage."+id,{mode:"exclusive"},fn);
 const pairExclusive=fn=>locks.request(prefix+"pair."+id,{mode:"exclusive"},fn);
 async function createPairExclusive(request){if(request?.registry!==names.registry||request?.anchor!==names.anchor)throw Error("Destination étrangère");let r,a;try{r=await openStagingPort(factory,names.registry,"create");a=await openStagingPort(factory,names.anchor,"create");return {registryPort:r,anchorPort:a,exclusive:pairExclusive}}catch(e){r?.close();a?.close();throw e}}
 return Object.freeze({names,journalName,exclusive,pairExclusive,createPairExclusive,openJournal:intent=>openStagingPort(factory,journalName,intent),openRegistry:intent=>openStagingPort(factory,names.registry,intent),openAnchor:intent=>openStagingPort(factory,names.anchor,intent)});
}
