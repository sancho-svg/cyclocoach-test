// R21P isolated fixture adapter: fictitious activity identities only.
export const DB='cyclocoach-r21p-sync-fictif-1';
const STORE='sync',KEY='cursor-and-queue';
function open(){
 return new Promise((ok,no)=>{
  const r=indexedDB.open(DB,1);
  let failed=false;
  r.onupgradeneeded=()=>r.result.createObjectStore(STORE);
  r.onerror=r.onblocked=()=>{failed=true;no(Error('BASE'))};
  r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();if(failed)db.close();else ok(db)};
 });
}
async function tx(mode,fn){
 const db=await open();
 try{return await new Promise((ok,no)=>{
  const t=db.transaction(STORE,mode,mode==='readwrite'?{durability:'strict'}:undefined),s=t.objectStore(STORE);
  let answer;
  t.oncomplete=()=>ok(answer);
  t.onabort=t.onerror=()=>no(Error('TRANSACTION'));
  const r=s.get(KEY);
  r.onsuccess=()=>{try{answer=fn(r.result,s)}catch{t.abort()}};
 })}finally{db.close()}
}
export function fixtureAdapter(){
 if(!globalThis.isSecureContext||!navigator.locks||!globalThis.indexedDB)throw Error('NAVIGATEUR');
 return Object.freeze({
  exclusive:job=>navigator.locks.request(DB,{mode:'exclusive',signal:AbortSignal.timeout(10000)},job),
  read:()=>tx('readonly',old=>old??null),
  cas:(rev,next)=>tx('readwrite',(old,s)=>{
   if((old?.revision??null)!==rev)return false;
   s.put(next,KEY);return true;
  })
 });
}
