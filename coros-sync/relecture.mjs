// Isolated experiment. No reads or writes on the application collection.
import {inspectFit} from '../banc-r21a-bilan-coros/fit-energy.mjs';
import {inventory,energy,totals} from '../banc-r21a-bilan-coros/bilan.mjs';
import {recordEvidence} from '../banc-r8c2-preuves/evidence.mjs';
import {readFIT} from '../fit.mjs';
const check=ok=>{if(!ok)throw Error('verification')};
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const random=()=>hex(crypto.getRandomValues(new Uint8Array(16)));
export async function witness(buf,salt=random()){
 check(/^[0-9a-f]{32}$/.test(salt));
 const f=await inspectFit(buf);
 const series=await recordEvidence(readFIT(buf).filter(m=>m.global===20));
 if(!series)return null;
 const values=[salt,f.kind,f.start,f.elapsed,f.timer,f.distanceCm,f.count,f.kcal,series];
 return salt+(await hash(JSON.stringify(values))).slice(0,32);
}
export async function compare(buf,reference){
 if(reference==='none')return 'SANS-REF';
 check(typeof reference==='string'&&/^[0-9a-f]{64}$/.test(reference));
 const actual=await witness(buf,reference.slice(0,32));
 return actual===null?'INCOMPLET':actual===reference?'ARCHIVE-OK':'ECART';
}
export function consolidate(first,second,summary){
 const a=energy(first),b=energy(second,summary);
 check(first.kind==='indoor'&&first.raw===second.raw&&first.signature===second.signature);
 check(a.status==='ok'&&b.status==='ok'&&b.source==='FIT+COROS'&&a.kcal===b.kcal&&a.perHour===b.perHour);
 const groups=inventory([first,second],[summary]);
 const t=totals(groups).indoor;
 check(groups.length===1&&groups[0].originals.length===1&&t.activities===1&&t.blocked===0&&t.kcal===a.kcal&&t.ms===a.timer);
 return a;
}
function open(name,create){
 return new Promise((ok,no)=>{
  const req=indexedDB.open(name,1);
  req.onupgradeneeded=()=>{if(create)req.result.createObjectStore('records');else req.transaction.abort()};
  req.onsuccess=()=>ok(req.result);req.onerror=()=>no(Error('open'));
 });
}
function erase(name){
 return new Promise((ok,no)=>{
  const req=indexedDB.deleteDatabase(name);
  req.onsuccess=()=>ok();req.onerror=req.onblocked=()=>no(Error('remove'));
 });
}
function write(db,id,cipher){
 return new Promise((ok,no)=>{
  const tx=db.transaction('records','readwrite'),s=tx.objectStore('records');
  const req=s.add(cipher,id);
  tx.oncomplete=()=>ok('new');
  tx.onabort=()=>tx.error?.name==='ConstraintError'?ok('duplicate'):no(Error('write'));
 });
}
function read(db,id){
 return new Promise((ok,no)=>{
  const tx=db.transaction('records'),s=tx.objectStore('records');
  const r=s.get(id),n=s.count();
  tx.oncomplete=()=>n.result===1&&r.result instanceof ArrayBuffer?ok(r.result):no(Error('count'));
  tx.onabort=()=>no(Error('read'));
 });
}
export async function offlineCheck({buf,fit,summary},reference){
 const name='cyclocoach-r21h-trial-'+random(),salt=random();
 let db,created=false,result='LOCAL-ECHEC';
 try{
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const params={name:'AES-GCM',iv:crypto.getRandomValues(new Uint8Array(12))};
  const cipher=await crypto.subtle.encrypt(params,key,buf);
  const id=await hash(salt+fit.signature);
  db=await open(name,true);created=true;
  check(await write(db,id,cipher)==='new');
  db.close();db=await open(name,false);
  const restored=await crypto.subtle.decrypt(params,key,await read(db,id));
  const readBack=await inspectFit(restored);
  consolidate(fit,readBack,summary);
  check(await write(db,await hash(salt+readBack.signature),cipher)==='duplicate');
  db.close();db=await open(name,false);
  const final=await crypto.subtle.decrypt(params,key,await read(db,id));
  check((await inspectFit(final)).raw===fit.raw);
  result='UNIQUE · '+await compare(final,reference);
 }catch{result='LOCAL-ECHEC'}
 finally{
  db?.close();
  if(created)try{await erase(name)}catch{return 'NETTOYAGE-A-VERIFIER'}
 }
 return result;
}
