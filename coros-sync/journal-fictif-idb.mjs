// R21N fixture only: IndexedDB metadata, never credentials. Dedicated database.
export const DB='cyclocoach-r21n-journal-fictif-1';
const STORE='journal', KEY='record';
function open(){
 return new Promise((ok,no)=>{
  const r=indexedDB.open(DB,1);
  r.onupgradeneeded=()=>r.result.createObjectStore(STORE);
  r.onerror=r.onblocked=()=>no(Error('BASE'));
  r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};
 });
}
async function tx(mode,fn){
 const db=await open();
 try{return await new Promise((ok,no)=>{
  const t=db.transaction(STORE,mode),s=t.objectStore(STORE);
  let result;
  t.oncomplete=()=>ok(result);
  t.onabort=t.onerror=()=>no(Error('TRANSACTION'));
  const r=s.get(KEY);
  r.onsuccess=()=>{try{result=fn(r.result,s)}catch{t.abort()}};
 })}finally{db.close()}
}
export function fixtureAdapter(){
 if(!globalThis.isSecureContext||!navigator.locks||!globalThis.indexedDB)throw Error('NAVIGATEUR');
 return Object.freeze({
  exclusive:job=>navigator.locks.request(DB,{mode:'exclusive',signal:AbortSignal.timeout(10000)},job),
  read:()=>tx('readonly',old=>old??null),
  compareAndSet:(revision,record)=>tx('readwrite',(old,s)=>{
   if((old?.revision??null)!==revision)return false;
   s.put(record,KEY);return true;
  })
 });
}
// Reset only this isolated, explicitly fictional database.
export function resetFixture(){
 return navigator.locks.request(DB,{mode:'exclusive',signal:AbortSignal.timeout(10000)},()=>new Promise((ok,no)=>{
  const r=indexedDB.deleteDatabase(DB);
  r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('NETTOYAGE'));
 }));
}
