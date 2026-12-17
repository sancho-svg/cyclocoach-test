// R19H : état de notification indépendant des cartes actives R19G.
const idOK=x=>typeof x==='string'&&/^cyclocoach-map-r19h-[a-zA-Z0-9_.-]{1,120}$/.test(x);
const req=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
const done=t=>new Promise((res,rej)=>{t.oncomplete=res;t.onabort=()=>rej(t.error??Error('transaction-aborted'));t.onerror=()=>{};});
export async function openCheckStore(name){
 if(!idOK(name)||!globalThis.navigator?.locks?.request)throw Error('check-store-unavailable');
 const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('state');const db=await req(r);
 db.onversionchange=()=>db.close();let active=0,closed=false;
 const guard=()=>{if(closed)throw Error('check-store-closed');};
 async function tx(mode,act){
  guard();active++;
  try{const t=db.transaction('state',mode),completion=done(t);completion.catch(()=>{});try{const result=await act(t.objectStore('state'));await completion;return result;}catch(e){try{t.abort();}catch{}await completion.catch(()=>{});throw e;}}
  finally{active--;}
 }
 return {
  close(){if(active)throw Error('check-store-in-use');closed=true;db.close();},
  async read(){return (await tx('readonly',s=>req(s.get('check'))))??null;},
  async write(value){return tx('readwrite',s=>req(s.put(value,'check')));},
  async exclusive(fn){
   guard();active++;
   try{return await navigator.locks.request(name+':check',{mode:'exclusive',ifAvailable:true},async lock=>{
    if(!lock)return {outcome:'check-in-progress',networkUsed:false};
    return fn();
   });}finally{active--;}
  }
 };
}
