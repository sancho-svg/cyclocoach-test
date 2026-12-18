import {SOURCES,validatePayload,serialize} from './bundle.mjs';
async function openExisting(name){
 return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let failed=false;
 r.onupgradeneeded=()=>{failed=true;r.transaction.abort();no(Error('SOURCE'))};r.onblocked=()=>{failed=true;no(Error('SOURCE'))};r.onerror=()=>no(Error('SOURCE'));
 r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)}});
}
async function read(s){
 const db=await openExisting(s.name);
 try{
  if(db.objectStoreNames.length!==1||db.objectStoreNames[0]!==s.store)throw Error('SOURCE');
  return await new Promise((ok,no)=>{const t=db.transaction(s.store,'readonly'),st=t.objectStore(s.store),key=st.getAllKeys(undefined,2),r=st.get('head');
   t.oncomplete=()=>{const k=key.result;if(k.length>1||(k.length===1&&k[0]!=='head')||(k.length===1&&r.result===undefined)){no(Error('SOURCE'));return}ok({headPresent:k.length===1,value:k.length?r.result:null})};t.onabort=()=>no(Error('SOURCE'));
  });
 }finally{db.close()}
}
export async function readContext(){
 const snapshot=async()=>{const p={schema:'R22G-private-context-v1'};for(const s of SOURCES)p[s.field]=await read(s);return validatePayload(p)};
 const first=await snapshot(),second=await snapshot(),a=serialize(first),b=serialize(second);
 if(a.length!==b.length||a.some((v,i)=>v!==b[i]))throw Error('CHANGED');return first;
}
