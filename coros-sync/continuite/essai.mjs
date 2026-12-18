import {identity,classify} from './rapprochement.mjs';
import {example} from '../indoor-fixture.mjs';
import {decide,initial} from '../session.mjs';
import {inventory,totals} from '../../banc-r21a-bilan-coros/bilan.mjs';
const name='cyclocoach-r21j-fictif-1',table='test',day=86400000;
const marker='R21J-demo-only';
const check=(v,code)=>{if(!v)throw Error(code)};
const grant={type:'GRANTED',generation:1,eu:true,scopeVerified:true,limitedToReads:true,committed:true,accessUntil:30*day,refreshUntil:180*day};
const start=()=>decide(decide(initial(),{type:'CONNECT',optIn:true,isolated:true,protectedStore:true,online:true},0).state,grant,0).state;
const signal=()=>AbortSignal.timeout(10000);
function open(){
 return new Promise((ok,no)=>{
  const req=indexedDB.open(name,1);
  req.onupgradeneeded=()=>req.result.createObjectStore(table);
  req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();ok(req.result)};
  req.onblocked=req.onerror=()=>no(Error('BASE'));
 });
}
async function transaction(op,mode='readonly'){
 const db=await open();
 try{
  return await new Promise((ok,no)=>{
   const tx=db.transaction(table,mode),s=tx.objectStore(table);
   tx.onabort=()=>no(Error('ANNULATION'));
   const requests=op(s,tx);
   tx.oncomplete=()=>ok(requests.map(r=>r.result));
  });
 }finally{db.close()}
}
const read=()=>transaction(s=>[s.get('key'),s.get('box'),s.get('revision'),s.count()]);
function write(key,box,revision,expected,interrupt=false){
 return transaction((s,tx)=>{
  const r=s.get('revision');
  r.onsuccess=()=>{
   if(r.result!==expected){tx.abort();return}
   s.put(key,'key');s.put(box,'box');
   s.put(revision,'revision').onsuccess=()=>{if(interrupt)tx.abort()};
  };
  return [];
 },'readwrite');
}
const lock=job=>navigator.locks.request(name,{mode:'exclusive',signal:signal()},job);
function clear(){
 return new Promise((ok,no)=>{
  const r=indexedDB.deleteDatabase(name);
  r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('NETTOYAGE'));
 });
}
const encoder=new TextEncoder();
const cipher=(iv,revision)=>({name:'AES-GCM',iv,additionalData:encoder.encode(marker+'-'+revision)});
async function seal(key,state,revision){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const data=await crypto.subtle.encrypt(cipher(iv,revision),key,encoder.encode(JSON.stringify({marker,state})));
 return {iv,data};
}
async function restore(){
 const [key,box,revision,count]=await read();
 check(count===3&&key?.extractable===false&&key?.algorithm?.name==='AES-GCM'&&[1,2].includes(revision),'CLE');
 const bytes=await crypto.subtle.decrypt(cipher(box.iv,revision),key,box.data);
 const data=JSON.parse(new TextDecoder().decode(bytes));check(data.marker===marker,'CLE');
 return {key,revision,state:data.state};
}
export function ready(){
 check(globalThis.isSecureContext&&globalThis.crypto?.subtle,'CHIFFREMENT');
 check(globalThis.indexedDB,'BASE');
 check(globalThis.navigator?.locks,'VERROU');
}
export async function prepare(){
 ready();
 return lock(async()=>{
  await clear();
  try{
   const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   await write(key,await seal(key,start(),1),1,undefined);
   check((await restore()).state.phase==='ready','PREPARATION');
  }catch(e){await clear();throw e}
 });
}
export async function rotate(){
 return lock(async()=>{
  const {key,revision,state}=await restore();
  const r=decide(state,{type:'OPEN',online:true},31*day);
  if(r.action==='READ'&&revision===2)return 'reuse';
  check(r.action==='ROTATE'&&revision===1,'ROTATION');
  const next=decide(r.state,{...grant,type:'ROTATED',generation:r.state.generation,replaced:true,
   accessUntil:61*day,refreshUntil:211*day},31*day);
  check(next.action==='READY','ROTATION');
  await write(key,await seal(key,next.state,2),2,1);
  return 'rotated';
 });
}
export async function samples(){
 const a=await identity(example({sub:7}));
 const b=await identity(example({sub:7,created:900000044}),'123456789012345678');
 const c=await identity(example({sub:7,hr:127}),'123456789012345678');
 const now=a.start+a.elapsed;
 check(classify([a],a,now)==='exact'&&classify([a],b,now)==='equivalent'&&classify([b],c,now)==='review','DOUBLON');
 const sum=totals(inventory([a,b])).road;
 check(sum.activities===1&&sum.kcal===360,'DOUBLON');
 return true;
}
export async function finish(){
 ready();
 try{
  await lock(async()=>{
   const {key,revision,state}=await restore();
   check(revision===1&&JSON.stringify(state)===JSON.stringify(start()),'REPRISE');
   check(decide(state,{type:'OPEN',online:false},31*day).action==='LOCAL_ONLY','RESEAU');
   const pending=decide(state,{type:'OPEN',online:true},31*day).state;
   const failed=decide(pending,{type:'INTERRUPTED',generation:pending.generation},31*day);
   check(failed.action==='REVIEW'&&decide(failed.state,{type:'OPEN',online:true},32*day).action==='REVIEW','COUPURE');
   // Local rollback occurs before any simulated provider operation.
   let aborted=false;
   try{await write(key,await seal(key,pending,2),2,1,true)}catch(e){aborted=e.message==='ANNULATION'}
   const original=await restore();
   check(aborted&&original.revision===1&&original.state.phase==='ready','COUPURE');
  });
  const result=await Promise.all([rotate(),rotate()]);
  check(result.sort().join(',')==='reuse,rotated','VERROU');
  const end=await restore();
  check(end.revision===2&&end.state.accessUntil===61*day,'ROTATION');
  await samples();
 }finally{await lock(clear)}
}
export const reset=()=>lock(clear);
