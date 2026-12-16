// R16E — atomic replayable fixture lifecycle, no real FIT or appointment database.
import {emptyLifecycle,replayLifecycle,appendLifecycle} from '../banc-r16d-cycle-rendezvous/lifecycle.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const guard=n=>ck(typeof n==='string'&&/^cyclocoach-r16e-fixture-[A-Za-z0-9_-]{1,60}$/.test(n),'fixture-database-required');
const LIMIT=16*1024*1024;
async function digest(payload){const bytes=new TextEncoder().encode(payload);ck(bytes.length<=LIMIT,'size-limit');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')}
export function openFixture(name){guard(name);return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;r.onupgradeneeded=()=>r.result.createObjectStore('events');r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)};r.onerror=()=>no(Error('open-refused'));r.onblocked=()=>{failed=true;no(Error('blocked'))}})}
export function dropFixture(name){guard(name);return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('delete-refused'))})}
function readRaw(db){guard(db.name);return new Promise((ok,no)=>{const tx=db.transaction('events','readonly'),st=tx.objectStore('events'),r=st.get('head'),keys=st.getAllKeys();tx.oncomplete=()=>{try{ck(keys.result.length===(r.result===undefined?0:1),'unknown-record');ok(r.result??null)}catch(e){no(e)}};tx.onabort=tx.onerror=()=>no(Error('read-refused'))})}
async function decode(raw){
 if(raw===null)return emptyLifecycle();
 ck(raw?.schema==='R16E-envelope-v1'&&Number.isSafeInteger(raw.revision)&&typeof raw.payload==='string'&&/^[a-f0-9]{64}$/.test(raw.sha256),'invalid-envelope');
 ck(await digest(raw.payload)===raw.sha256,'digest-divergent');
 const r=JSON.parse(raw.payload);replayLifecycle(r);ck(r.revision===raw.revision&&JSON.stringify(r)===raw.payload,'payload-divergent');return r;
}
export async function readFixture(db){return decode(await readRaw(db))}
export async function appendFixture(db,command,{active=()=>true}={}){
 guard(db.name);ck(active(),'interrupted');const cmd=structuredClone(command),raw=await readRaw(db),old=await decode(raw);
 ck(active(),'interrupted');const next=appendLifecycle(old,cmd),payload=JSON.stringify(next),sha256=await digest(payload),envelope={schema:'R16E-envelope-v1',revision:next.revision,payload,sha256};
 ck(active(),'interrupted');
 await new Promise((ok,no)=>{const tx=db.transaction('events','readwrite'),st=tx.objectStore('events'),r=st.get('head'),count=st.count();tx.oncomplete=()=>ok();tx.onabort=tx.onerror=()=>no(Error('write-aborted'));
 const commit=()=>{if(r.readyState!=='done'||count.readyState!=='done')return;try{ck(active()&&same(r.result??null,raw)&&count.result===(raw?1:0),'stale-or-interrupted');st.put(envelope,'head')}catch{tx.abort()}};
 r.onsuccess=commit;count.onsuccess=commit;
 });
 // A later concurrent append is allowed. Confirm the committed event prefix.
 try{const actual=await readFixture(db);ck(actual.revision>=next.revision&&same(actual.events.slice(0,next.revision),next.events),'readback-divergent');return {committed:true,postWriteVerified:true,register:actual,simulation:true}}
 catch{return {committed:true,postWriteVerified:false,register:null,simulation:true}}
}
