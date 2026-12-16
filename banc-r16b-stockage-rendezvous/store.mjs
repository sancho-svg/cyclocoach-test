// R16B — dedicated local register for declarations only; no migration of FIT or simulated journals.
import {emptyRegister,validateRegister,declareHistory} from '../banc-r16a-registre-rendezvous/register.mjs';
export const REAL='cyclocoach-r16b-declared-appointments-v1';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fixture=n=>typeof n==='string'&&/^cyclocoach-r16b-fixture-[A-Za-z0-9_-]{1,60}$/.test(n);
const guard=n=>ck(n===REAL||fixture(n),'database-not-allowed');
export function openRegister(name=REAL,{create=false,explicit=false}={}){
 guard(name);ck(!create||explicit===true,'initialization-not-confirmed');
 if(name===REAL&&create)ck(typeof navigator!=='undefined'&&!navigator.onLine&&typeof document!=='undefined'&&!document.hidden,'offline-visible-required');
 return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false,absent=false;
 r.onupgradeneeded=e=>{if(!create){failed=true;absent=e.oldVersion===0;r.transaction.abort();return}r.result.createObjectStore('register')};
 r.onerror=()=>{if(absent)ok(null);else no(Error('open-refused'))};r.onblocked=()=>{failed=true;no(Error('blocked'))};
 r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)};
 });
}
export function readRegister(db){
 guard(db.name);return new Promise((ok,no)=>{const tx=db.transaction('register','readonly'),r=tx.objectStore('register').get('head');let value;
 r.onsuccess=()=>{try{value=validateRegister(r.result??emptyRegister())}catch{tx.abort()}};
 tx.oncomplete=()=>ok(value);tx.onabort=tx.onerror=()=>no(Error('read-refused'));
 });
}
export async function inspectRegister(name=REAL){
 const db=await openRegister(name);if(!db)return {present:false,register:emptyRegister()};
 try{return {present:true,register:await readRegister(db)}}finally{db.close()}
}
export async function writeDeclaration(db,command,{active=()=>true,now=()=>Date.now()}={}){
 guard(db.name);ck(command?.explicit===true&&active(),'explicit-write-required');
 if(db.name===REAL)ck(typeof navigator!=='undefined'&&!navigator.onLine&&!document.hidden,'offline-visible-required');
 const cmd=JSON.parse(JSON.stringify(command));
 const valid=()=>active()&&(fixture(db.name)||!navigator.onLine&&!document.hidden);
 const next=await new Promise((ok,no)=>{const tx=db.transaction('register','readwrite'),st=tx.objectStore('register'),r=st.get('head');let value;
 tx.oncomplete=()=>ok(value);tx.onabort=tx.onerror=()=>no(Error('write-aborted'));
 r.onsuccess=()=>{try{ck(valid(),'interrupted');const old=validateRegister(r.result??emptyRegister());value=declareHistory(old,cmd,now());ck(valid(),'interrupted');if(value!==old||r.result===undefined)st.put(value,'head')}catch{tx.abort()}};
 });
 // A concurrent append may follow this transaction; require the committed prefix.
 try{const actual=await readRegister(db);ck(actual.revision>=next.revision&&same(actual.events.slice(0,next.revision),next.events),'readback-divergent');return {committed:true,postWriteVerified:true,register:actual}}
 catch{return {committed:true,postWriteVerified:false,register:null}}
}
export function dropFixture(name){ck(fixture(name),'deletion-forbidden');return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('delete-refused'))})}
