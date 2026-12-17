// Isolated private database, separate from archives and production registers.
const NAME='cyclocoach-r18x-private-phone-traces-v1';
export function openStore(){return new Promise((ok,no)=>{const r=indexedDB.open(NAME,1);r.onupgradeneeded=()=>{r.result.createObjectStore('captures');r.result.createObjectStore('meta')};r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};r.onerror=r.onblocked=()=>no(Error('storage-unavailable'))})}
const check=(db,id)=>{if(db?.name!==NAME||typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))throw Error('wrong-storage')};
export function checkpoint(db,id,trace){check(db,id);if(!['recording','finished'].includes(trace?.phase))throw Error('wrong-phase');return new Promise((ok,no)=>{
 const tx=db.transaction(['captures','meta'],'readwrite'),st=tx.objectStore('captures'),meta=tx.objectStore('meta'),r=st.get(id);
 r.onsuccess=()=>{const old=r.result;if(old&&(old.phase==='finished'||trace.startedAt!==old.startedAt||trace.points.length<old.points.length)){tx.abort();return}
 st.put(trace,id);meta.put(id,'latest')};
 tx.oncomplete=ok;tx.onabort=tx.onerror=()=>no(Error('checkpoint-refused'));
})}
export function latest(db){if(db?.name!==NAME)throw Error('wrong-storage');return new Promise((ok,no)=>{
 const tx=db.transaction(['captures','meta'],'readonly'),m=tx.objectStore('meta').get('latest');let trace=null,id=null;
 m.onsuccess=()=>{id=m.result??null;if(id){const r=tx.objectStore('captures').get(id);r.onsuccess=()=>{trace=r.result??null}}};
 tx.oncomplete=()=>ok({id,trace});tx.onabort=tx.onerror=()=>no(Error('read-refused'));
})}
export function forget(db,id){check(db,id);return new Promise((ok,no)=>{const t=db.transaction(['captures','meta'],'readwrite'),st=t.objectStore('meta'),r=st.get('latest');t.objectStore('captures').delete(id);r.onsuccess=()=>{if(r.result===id)st.delete('latest')};t.oncomplete=ok;t.onabort=t.onerror=()=>no(Error('delete-refused'))})}
