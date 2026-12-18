// R22N counts only, exact source-audited database/store pairs; no data or keys copied.
export const extras=Object.freeze([
 ['CycloCoach-GPX-C41-parcours',['gpx']],
 ['cyclocoach-antoine-p1-private',['voice']],
 ['CycloCoach-H5-D810-CANDIDATE',['rides','settings']],
 ['cyclocoach-r9r-external-recovery-v1',['recovery']],
 ['cyclocoach-r10x-solutions-pilot-v1',['ledger']],
 ['CycloCoachRoutes',['routes']],
 ['cyclocoach-r16b-declared-appointments-v1',['register']],
 ['cyclocoach-r18x-private-phone-traces-v1',['captures','meta']],
 ['cyclocoach-r11b-library-v1',['library']],
 ['CycloCoach-GPX-cartes-C44-isole',['zones']]
]);
export const terrain=Object.freeze(Array.from({length:9},(_,i)=>['cyclocoach-terrain-guide-g'+(i+1),i<4?['rides']:['rides','private-traces']]));
export const legacyKeys=Object.freeze(['cyclocoach-h6d1-local-v1','cyclocoach-h6d2-tracking-v1','cyclocoach-h6g3a2-tracking-v2']);
const names=new Map([...extras,...terrain]);
const check=(x,m='REVIEW')=>{if(!x)throw Error(m)};
async function counts(name,idb){
 const stores=names.get(name);check(stores);
 let db;
 try{db=await new Promise((ok,no)=>{const r=idb.open(name,1);let failed=false;
 r.onupgradeneeded=()=>{failed=true;r.transaction.abort();no(Error('CHANGED'))};
 r.onblocked=()=>{failed=true;no(Error('DB'))};r.onerror=()=>no(Error('DB'));r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)}});
 check(db.objectStoreNames.length===stores.length&&stores.every(n=>db.objectStoreNames.contains(n)));
 const values=await new Promise((ok,no)=>{const t=db.transaction(stores,'readonly'),rs=stores.map(n=>t.objectStore(n).count());t.oncomplete=()=>ok(rs.map(r=>r.result));t.onabort=()=>no(Error('DB'))});
 check(values.every(v=>Number.isSafeInteger(v)&&v>=0));
 return values.map(v=>v>0?'P':'E');
 }finally{db?.close()}
}
const statuses=(n,s)=>Array(n).fill(s);
export async function inspect(env=globalThis,progress=()=>{}){
 if(typeof env.indexedDB?.databases!=='function')return {status:'UNSUPPORTED'};
 let before;
 const metadata=async()=>{const a=await env.indexedDB.databases();check(Array.isArray(a)&&a.every(x=>typeof x.name==='string'&&Number.isSafeInteger(x.version)&&x.version>0)&&new Set(a.map(x=>x.name)).size===a.length);return new Map(a.map(x=>[x.name,x.version]))};
 try{before=await metadata()}catch{return {status:'REVIEW'}}
 const results=new Map();
 for(const [name,stores] of names){
  if(progress()===false)return {status:'INTERROMPU'};if(!before.has(name)){results.set(name,statuses(stores.length,'A'));continue}
  if(before.get(name)!==1){results.set(name,statuses(stores.length,'R'));continue}
  try{results.set(name,await counts(name,env.indexedDB))}catch{results.set(name,statuses(stores.length,'R'))}
 }
 let ls='XXX';
 try{
  const readKeys=()=>{const n=env.localStorage.length;check(Number.isSafeInteger(n)&&n>=0&&n<=10000);const keys=Array.from({length:n},(_,i)=>env.localStorage.key(i));check(keys.every(k=>typeof k==='string')&&new Set(keys).size===keys.length);return keys.sort()};
  const a=readKeys(),b=readKeys();check(JSON.stringify(a)===JSON.stringify(b));ls=legacyKeys.map(k=>Number(a.includes(k))).join('');
 }catch{}
 try{const after=await metadata();if([...names].some(([name])=>before.get(name)!==after.get(name)))return {status:'CHANGED'}}catch{return {status:'REVIEW'}}
 // Candidate and ghost: distinguish both stores; no assumption that metadata is personal content.
 return {status:'OK',extra:extras.map(([name])=>results.get(name).join('')).join('-'),rides:terrain.map(([name])=>results.get(name)[0]).join(''),traces:terrain.slice(4).map(([name])=>results.get(name)[1]).join(''),legacy:ls};
}
export function line(r){return r.status!=='OK'?'R22N · '+r.status+' · NON-ACTIVE':'R22N · EXTRA-'+r.extra+' · TERRAIN-'+r.rides+' · TRACES-'+r.traces+' · LS-'+r.legacy+' · NON-ACTIVE'}
