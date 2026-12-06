// C84 : banc fictif isolé. Aucune mesure, aucun FIT, aucune position, aucun réseau.
export const NS='cyclocoach-c84-fiction-v1';
const copy=x=>structuredClone(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const states=['active','suspended','finished'];
const stable=x=>Array.isArray(x)?'['+x.map(stable).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':JSON.stringify(x);
export async function seal(s){return {data:copy(s),hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stable(s)))),b=>b.toString(16).padStart(2,'0')).join('')};}
export function valid(s){return !!s&&s.schema==='C84-fiction-v1'&&typeof s.id==='string'&&s.id.length>0&&states.includes(s.state)&&['rev','created','saved','seconds','samples','both','cadMissing','hrMissing','interruptions','unknownMs'].every(k=>int(s[k]))&&s.saved>=s.created&&s.seconds===s.samples&&s.both<=s.samples&&s.cadMissing<=s.samples&&s.hrMissing<=s.samples&&s.both>=Math.max(0,s.samples-s.cadMissing-s.hrMissing)&&s.both<=s.samples-Math.max(s.cadMissing,s.hrMissing)&&Array.isArray(s.events)&&s.events.length<=30&&s.events.every(e=>int(e.at)&&typeof e.type==='string');}
export async function verified(r){return !!r&&valid(r.data)&&r.hash===(await seal(r.data)).hash;}
export function start(at=Date.now(),id=crypto.randomUUID()){if(!int(at))throw Error('Horloge invalide');return {schema:'C84-fiction-v1',id,rev:0,state:'active',created:at,saved:at,seconds:0,samples:0,both:0,cadMissing:0,hrMissing:0,interruptions:0,unknownMs:0,events:[{at,type:'départ fictif'}]};}
export function transition(s,action,at=Date.now()){
 if(!valid(s)||!int(at)||at<s.saved)throw Error('État ou horloge invalide');const n=copy(s);n.rev++;n.saved=at;
 const event=type=>{n.events=[...n.events,{at,type}].slice(-30);};
 if(action.type==='sample'){
  if(s.state!=='active'||!int(action.seconds)||action.seconds<1||action.seconds>5||!['both','cadMissing','hrMissing','none'].includes(action.kind))throw Error('Lot fictif invalide');
  n.seconds+=action.seconds;n.samples+=action.seconds;
  if(action.kind==='both')n.both+=action.seconds;
  if(['cadMissing','none'].includes(action.kind))n.cadMissing+=action.seconds;
  if(['hrMissing','none'].includes(action.kind))n.hrMissing+=action.seconds;
 }else if(action.type==='interrupt'){
  if(s.state!=='active')throw Error('Session non active');n.state='suspended';n.interruptions++;n.unknownMs+=at-s.saved;event('interruption : intervalle non observé');
 }else if(action.type==='resume'){
  if(s.state!=='suspended')throw Error('Reprise non autorisée');n.state='active';n.unknownMs+=at-s.saved;event('reprise explicite fictive');
 }else if(action.type==='finish'){
  if(s.state==='finished')throw Error('Déjà terminée');n.state='finished';if(s.state==='suspended')n.unknownMs+=at-s.saved;else n.unknownMs+=at-s.saved;event('fin volontaire');
 }else throw Error('Action inconnue');
 if(!valid(n))throw Error('Résultat invalide');return n;
}
function dbOpen(ns){return new Promise((ok,no)=>{const r=indexedDB.open(ns,1);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints');r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('Base bloquée'));r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result);};});}
async function read(ns){const db=await dbOpen(ns);try{return await new Promise((ok,no)=>{const t=db.transaction('checkpoints','readonly'),r=t.objectStore('checkpoints').get('session');t.oncomplete=()=>ok(r.result??null);t.onabort=()=>no(t.error||Error('Lecture annulée'));});}finally{db.close();}}
async function cas(ns,expected,next,abort=false){const db=await dbOpen(ns);try{return await new Promise((ok,no)=>{let t;try{t=db.transaction('checkpoints','readwrite',{durability:'strict'});}catch{t=db.transaction('checkpoints','readwrite');}let reason='Écriture annulée';const st=t.objectStore('checkpoints'),r=st.get('session');r.onsuccess=()=>{if(stable(r.result??null)!==stable(expected)){reason='Conflit : autre onglet ou modification concurrente';t.abort();return;}st.put(next,'session');if(abort){reason='Transaction annulée volontairement (test)';t.abort();}};t.oncomplete=()=>ok();t.onabort=()=>no(Error(reason));t.onerror=()=>{};});}finally{db.close();}}
export function createStore(ns=NS){if(ns!==NS&&!/^cyclocoach-c84-test-[0-9a-f-]{36}$/.test(ns))throw Error('Espace interdit');let loaded=null,record=null,warning='';
 async function open(){loaded=await read(ns);record=null;warning='';if(!loaded)return null;const p=await verified(loaded.head),b=await verified(loaded.previous);if(p){record=loaded.head;if(loaded.previous&&(!b||loaded.previous.data.id!==record.data.id||loaded.previous.data.rev!==record.data.rev-1))warning='Point précédent non valide ; principal utilisable.';}else if(b){record=loaded.previous;warning='Dernier point invalide : reprise du précédent, perte possible du dernier lot.';}else throw Error('Aucun point valide : données conservées, écriture interdite');return copy(record.data);}
 async function commit(s,abort=false){const next=await seal(s);await cas(ns,loaded,{head:next,previous:record},abort);loaded={head:next,previous:record};record=next;return copy(s);}
 return {open,warning:()=>warning,snapshot:()=>record?copy(record.data):null,
  begin:async at=>{if(loaded!==null||await read(ns)!==null)throw Error('Session existante : aucun écrasement');return commit(start(at));},
  apply:async (a,at,abort=false)=>{if(!record)throw Error('Aucune session ouverte');return commit(transition(record.data,a,at),abort);},
  // Opérations de panne réservées aux tests isolés.
  corruptForTest:async which=>{if(ns===NS)throw Error('Interdit dans le banc manuel');const r=await read(ns);if(!r)throw Error('Absent');const n=copy(r);if(which==='head'||which==='both')n.head.hash='invalide';if(which==='both'&&n.previous)n.previous.hash='invalide';await cas(ns,r,n);},
  resetTest:async()=>{if(ns===NS)throw Error('Interdit');await new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(ns);r.onsuccess=ok;r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('Effacement bloqué'));});}
 };
}
export function diagnostic(s){if(!valid(s))throw Error('Diagnostic invalide');return {schema:'CycloCoach-C84-diagnostic-fiction-v1',fiction:true,session:copy(s),notes:'Temps fictif observé seulement. Intervalle depuis le dernier point non observé, sans reconstruction. Aucune donnée sportive réelle. Copie précédente locale au même stockage, pas sauvegarde externe.'};}
