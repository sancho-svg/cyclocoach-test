// C85 : stockage indépendant de diagnostics anti-veille, aucun enregistrement sportif.
export const NS='cyclocoach-c85-wake-v1';
const copy=x=>structuredClone(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const stable=x=>Array.isArray(x)?'['+x.map(stable).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':JSON.stringify(x);
const keys=['requests','grants','refusals','losses','hidden','retries','releaseErrors','elapsed','protectedMs'];
const empty=()=>Object.fromEntries(keys.map(k=>[k,0]));
function metrics(m){return !!m&&keys.every(k=>int(m[k]))&&m.protectedMs<=m.elapsed&&m.grants+m.refusals<=m.requests&&m.retries<=m.requests;}
export function valid(s){return !!s&&s.schema==='C85-wake-v1'&&typeof s.id==='string'&&['active','suspended','finished'].includes(s.state)&&['rev','created','saved','interruptions','pauses','unknownMs'].every(k=>int(s[k]))&&s.saved>=s.created&&metrics(s.total)&&metrics(s.current)&&keys.every(k=>s.total[k]>=s.current[k])&&['none','interrupt','pause'].includes(s.suspension)&&Array.isArray(s.events)&&s.events.length<=50&&s.events.every(e=>int(e.at)&&typeof e.type==='string');}
export async function seal(s){return {data:copy(s),hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stable(s)))),b=>b.toString(16).padStart(2,'0')).join('')};}
export async function verified(r){return !!r&&valid(r.data)&&r.hash===(await seal(r.data)).hash;}
export function start(at=Date.now(),id=crypto.randomUUID()){if(!int(at))throw Error('Horloge invalide');return {schema:'C85-wake-v1',id,rev:0,state:'active',created:at,saved:at,total:empty(),current:empty(),interruptions:0,pauses:0,unknownMs:0,suspension:'none',events:[{at,type:'départ du test anti-veille'}]};}
export function compact(s){return Object.fromEntries(keys.map(k=>[k,Math.floor(s[k])]));}
export function transition(s,a,at=Date.now()){
 if(!valid(s)||!int(at)||at<s.saved)throw Error('État ou horloge invalide');const n=copy(s);n.rev++;n.saved=at;
 const event=type=>{n.events=[...n.events,{at,type}].slice(-50);};
 if(a.type==='checkpoint'){
  if(s.state!=='active'||!metrics(a.metrics)||keys.some(k=>a.metrics[k]<s.current[k]))throw Error('Point anti-veille invalide');
  const elapsed=a.metrics.elapsed-s.current.elapsed;
  if(elapsed>15000)throw Error('Intervalle trop long : durée non confirmée');
  for(const k of keys)n.total[k]+=a.metrics[k]-s.current[k];n.current=copy(a.metrics);
  if(a.label)event(String(a.label).slice(0,200));
 }else if(a.type==='interrupt'||a.type==='pause'){
  if(s.state!=='active')throw Error('Session non active');n.state='suspended';n.suspension=a.type;
  if(a.type==='interrupt'){n.interruptions++;n.unknownMs+=at-s.saved;if(a.metrics){const m={...a.metrics,elapsed:s.current.elapsed,protectedMs:s.current.protectedMs};if(!metrics(m)||keys.some(k=>m[k]<s.current[k]))throw Error('Compteurs interruption invalides');for(const k of keys)n.total[k]+=m[k]-s.current[k];n.current=m;}}else n.pauses++;
  event(a.type==='interrupt'?'Interruption : '+String(a.reason||'réouverture').slice(0,120):'Suspension volontaire');
 }else if(a.type==='resume'){
  if(s.state!=='suspended')throw Error('Reprise non autorisée');if(s.suspension==='interrupt')n.unknownMs+=at-s.saved;n.state='active';n.suspension='none';n.current=empty();event('Reprise explicite');
 }else if(a.type==='finish'){
  if(s.state==='finished')throw Error('Déjà terminée');if(s.state==='suspended'&&s.suspension==='interrupt')n.unknownMs+=at-s.saved;n.state='finished';n.suspension='none';event('Fin volontaire');
 }else throw Error('Action inconnue');
 if(!valid(n))throw Error('Résultat invalide');return n;
}
function dbOpen(ns){return new Promise((ok,no)=>{const r=indexedDB.open(ns,1);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints');r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('Base bloquée'));r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result);};});}
async function read(ns){const db=await dbOpen(ns);try{return await new Promise((ok,no)=>{const t=db.transaction('checkpoints','readonly'),r=t.objectStore('checkpoints').get('session');t.oncomplete=()=>ok(r.result??null);t.onabort=()=>no(t.error||Error('Lecture annulée'));});}finally{db.close();}}
async function cas(ns,expected,next,abort=false){const db=await dbOpen(ns);try{return await new Promise((ok,no)=>{let t;try{t=db.transaction('checkpoints','readwrite',{durability:'strict'});}catch{t=db.transaction('checkpoints','readwrite');}let reason='Écriture annulée';const st=t.objectStore('checkpoints'),r=st.get('session');r.onsuccess=()=>{if(stable(r.result??null)!==stable(expected)){reason='Conflit : autre onglet ou modification concurrente';t.abort();return;}st.put(next,'session');if(abort){reason='Transaction annulée volontairement (test)';t.abort();}};t.oncomplete=()=>ok();t.onabort=()=>no(Error(reason));t.onerror=()=>{};});}finally{db.close();}}
export function createStore(ns=NS){if(ns!==NS&&!/^cyclocoach-c85-test-[0-9a-f-]{36}$/.test(ns))throw Error('Espace interdit');let loaded=null,record=null,warning='';
 async function open(){loaded=await read(ns);record=null;warning='';if(!loaded)return null;const p=await verified(loaded.head),b=await verified(loaded.previous);if(p){record=loaded.head;if(loaded.previous&&(!b||loaded.previous.data.id!==record.data.id||loaded.previous.data.rev!==record.data.rev-1))warning='Point précédent non valide ; principal utilisable.';}else if(b){record=loaded.previous;warning='Dernier point invalide : reprise du précédent, perte possible du dernier point.';}else throw Error('Aucun point valide : données conservées, écriture interdite');return copy(record.data);}
 async function commit(s,abort=false){const next=await seal(s);await cas(ns,loaded,{head:next,previous:record},abort);loaded={head:next,previous:record};record=next;return copy(s);}
 return {open,warning:()=>warning,snapshot:()=>record?copy(record.data):null,
  begin:async at=>{if(loaded!==null||await read(ns)!==null)throw Error('Session existante : aucun écrasement');return commit(start(at));},
  apply:async (a,at,abort=false)=>{if(!record)throw Error('Aucune session ouverte');return commit(transition(record.data,a,at),abort);},
  // Opérations de panne réservées aux tests isolés.
  corruptForTest:async which=>{if(ns===NS)throw Error('Interdit dans le banc manuel');const r=await read(ns);if(!r)throw Error('Absent');const n=copy(r);if(which==='head'||which==='both')n.head.hash='invalide';if(which==='both'&&n.previous)n.previous.hash='invalide';await cas(ns,r,n);},
  resetTest:async()=>{if(ns===NS)throw Error('Interdit');await new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(ns);r.onsuccess=ok;r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('Effacement bloqué'));});}
 };
}
export function diagnostic(s){if(!valid(s))throw Error('Diagnostic invalide');return {schema:'CycloCoach-C85-diagnostic-wake-v1',test:true,session:copy(s),notes:'Anti-veille réelle si API disponible ; durées de verrou rapportées par le navigateur, non preuve de luminosité physique. Durées confirmées par points sauvegardés seulement. Intervalles non observés approximatifs. Aucun GPS, BLE ou FIT. Deux points dans une même base locale.'};}
