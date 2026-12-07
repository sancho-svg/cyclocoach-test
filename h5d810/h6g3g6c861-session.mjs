// C861 : stockage indépendant de diagnostics BLE, aucun enregistrement sportif.
export const NS='cyclocoach-c861-ble-v1';
const copy=x=>structuredClone(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const stable=x=>Array.isArray(x)?'['+x.map(stable).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':JSON.stringify(x);
const kinds=['cadence','heart'];
const types=['chooser','manual_attempt','auto_attempt','timeout','subscribed','first_valid','loss','local_cut','failed','chooser_failed','stopped','cleanup_error','known_attempt','standby_attempt','budget_rearmed','remembered','permission_missing','permission_unavailable','permission_error','known_found','forgotten'];
const zero=()=>Object.fromEntries(types.map(k=>[k,0]));
const system=['start','interrupt','resume','finish','dura_ok','dura_issue','dura_unknown','ble_first'];
export function valid(s){return !!s&&s.schema==='C861-ble-v1'&&typeof s.id==='string'&&['active','suspended','finished'].includes(s.state)&&['rev','created','saved','interruptions','unknownMs'].every(k=>int(s[k]))&&s.saved>=s.created&&kinds.every(k=>s.counts?.[k]&&Object.keys(s.counts[k]).length===types.length&&types.every(t=>int(s.counts[k][t])))&&Array.isArray(s.events)&&s.events.length<=100&&s.events.every(e=>int(e.at)&&e.at>=s.created&&e.at<=s.saved&&(e.kind==='system'?system.includes(e.type):kinds.includes(e.kind)&&types.includes(e.type)));}
export function start(at=Date.now(),id=crypto.randomUUID()){if(!int(at))throw Error('Horloge invalide');return {schema:'C861-ble-v1',id,rev:0,state:'active',created:at,saved:at,interruptions:0,unknownMs:0,counts:{cadence:zero(),heart:zero()},events:[{at,kind:'system',type:'start'}]};}
export function transition(s,a,at=Date.now()){
 if(!valid(s)||!int(at)||at<s.saved||s.state==='finished')throw Error('État ou horloge invalide');const n=copy(s);n.rev++;n.saved=at;let kind='system',type=a.type;
 if(a.type==='sensor'){if(s.state!=='active'||!kinds.includes(a.kind)||!types.includes(a.event))throw Error('Événement capteur invalide');kind=a.kind;type=a.event;n.counts[kind][type]++;}
 else if(type==='interrupt'&&s.state==='active'){n.state='suspended';n.interruptions++;n.unknownMs+=at-s.saved;}
 else if(type==='resume'&&s.state==='suspended'){n.state='active';n.unknownMs+=at-s.saved;}
 else if(type==='finish'){if(s.state==='suspended')n.unknownMs+=at-s.saved;n.state='finished';}
 else if(!['dura_ok','dura_issue','dura_unknown','ble_first'].includes(type)||s.state!=='active')throw Error('Action interdite');
 n.events=[...n.events,{at,kind,type}].slice(-100);if(!valid(n))throw Error('Résultat invalide');return n;
}
export async function seal(s){return {data:copy(s),hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stable(s)))),b=>b.toString(16).padStart(2,'0')).join('')};}
export async function verified(r){return !!r&&valid(r.data)&&r.hash===(await seal(r.data)).hash;}
function dbOpen(ns){return new Promise((ok,no)=>{const r=indexedDB.open(ns,1);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints');r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('Base bloquée'));r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result);};});}
async function read(ns){const db=await dbOpen(ns);try{return await new Promise((ok,no)=>{const t=db.transaction('checkpoints','readonly'),r=t.objectStore('checkpoints').get('session');t.oncomplete=()=>ok(r.result??null);t.onabort=()=>no(t.error||Error('Lecture annulée'));});}finally{db.close();}}
async function cas(ns,expected,next,abort=false){const db=await dbOpen(ns);try{return await new Promise((ok,no)=>{let t;try{t=db.transaction('checkpoints','readwrite',{durability:'strict'});}catch{t=db.transaction('checkpoints','readwrite');}let reason='Écriture annulée';const st=t.objectStore('checkpoints'),r=st.get('session');r.onsuccess=()=>{if(stable(r.result??null)!==stable(expected)){reason='Conflit : autre onglet ou modification concurrente';t.abort();return;}st.put(next,'session');if(abort){reason='Transaction annulée volontairement (test)';t.abort();}};t.oncomplete=()=>ok();t.onabort=()=>no(Error(reason));t.onerror=()=>{};});}finally{db.close();}}
export function createStore(ns=NS){if(ns!==NS&&!/^cyclocoach-c861-test-[0-9a-f-]{36}$/.test(ns))throw Error('Espace interdit');let loaded=null,record=null,warning='';
 async function open(){loaded=await read(ns);record=null;warning='';if(!loaded)return null;const p=await verified(loaded.head),b=await verified(loaded.previous);if(p){record=loaded.head;if(loaded.previous&&(!b||loaded.previous.data.id!==record.data.id||loaded.previous.data.rev!==record.data.rev-1))warning='Point précédent non valide ; principal utilisable.';}else if(b){record=loaded.previous;warning='Dernier point invalide : reprise du précédent, perte possible du dernier point.';}else throw Error('Aucun point valide : données conservées, écriture interdite');return copy(record.data);}
 async function commit(s,abort=false,renew=false){const next=await seal(s);const archives=loaded?.archives??[];if(!Array.isArray(archives))throw Error('Archives illisibles');const envelope={head:next,previous:renew?null:record,archives:renew?[...archives,record]:archives};await cas(ns,loaded,envelope,abort);loaded=envelope;record=next;return copy(s);}
 return {open,warning:()=>warning,snapshot:()=>record?copy(record.data):null,
  begin:async at=>{if(loaded!==null||await read(ns)!==null)throw Error('Session existante : aucun écrasement');return commit(start(at));},
  restart:async (at,abort=false)=>{if(!record||record.data.state!=='finished'||!await verified(record))throw Error('Seule une session terminée valide peut être archivée');if(at<record.data.saved)throw Error('Horloge invalide');return commit(start(at),abort,true);},
  archives:async()=>{const a=loaded?.archives??[];if(!Array.isArray(a))throw Error('Archives illisibles');const out=[];for(const r of a){if(!await verified(r)||r.data.state!=='finished')throw Error('Archive invalide : données conservées');out.push(copy(r.data));}return out;},
  apply:async (a,at,abort=false)=>{if(!record)throw Error('Aucune session ouverte');return commit(transition(record.data,a,at),abort);},
  // Opérations de panne réservées aux tests isolés.
  corruptForTest:async which=>{if(ns===NS)throw Error('Interdit dans le banc manuel');const r=await read(ns);if(!r)throw Error('Absent');const n=copy(r);if(which==='head'||which==='both')n.head.hash='invalide';if(which==='both'&&n.previous)n.previous.hash='invalide';await cas(ns,r,n);},
  resetTest:async()=>{if(ns===NS)throw Error('Interdit');await new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(ns);r.onsuccess=ok;r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('Effacement bloqué'));});}
 };
}
export function diagnostic(s){if(!valid(s))throw Error('Diagnostic invalide');return {schema:'CycloCoach-C861-diagnostic-ble-v1',test:true,session:copy(s),notes:'Événements techniques uniquement, sans FC/cadence brute, nom ou identifiant de capteur, GPS ou FIT. Dura déclaré manuellement. Intervalle depuis le dernier événement confirmé, pas durée roulée. Coupure locale distincte de perte GATT réelle. Deux points dans la même base.'};}
