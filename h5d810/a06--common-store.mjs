// A06: isolated experimental IndexedDB, local only, no real data, no network.
const SCHEMA=1, MODE='simulation', PREFIX='cyclocoach.a06.test.', MAX=8*1024*1024;
const fail=m=>{throw Error(m)}, clone=structuredClone, enc=new TextEncoder(), dec=new TextDecoder('utf-8',{fatal:true});
const exact=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join()===keys.slice().sort().join();
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const ident=x=>typeof x==='string'&&/^fixture-[a-zA-Z0-9_-]{1,80}$/.test(x);
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const isPrefix=(a,b)=>a.length<=b.length&&a.every((v,i)=>same(v,b[i]));
const payloadKeys=['sessions','profile','strategy','sensations','missed','completeWeeks'];
const allowed=n=>typeof n==='string'&&/^cyclocoach\.a06\.test\.[a-zA-Z0-9-]{1,80}$/.test(n);
const MAGIC=enc.encode('CCAS0601'), HEADER=36, ITER=600000;
async function derive(pass,salt){if(typeof pass!=='string'||pass.length<16||pass.length>1024)fail('Phrase secrète de 16 à 1024 caractères requise');const raw=enc.encode(pass);try{const k=await crypto.subtle.importKey('raw',raw,'PBKDF2',false,['deriveKey']);return await crypto.subtle.deriveKey({name:'PBKDF2',salt,hash:'SHA-256',iterations:ITER},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}finally{raw.fill(0)}}
export function createCommonStore({mode,makeCoach,profile,strategy}={}){
 if(mode!==MODE||typeof makeCoach!=='function'||typeof profile?.replay!=='function'||typeof strategy?.replay!=='function')fail('Moteurs fictifs explicites requis');
 const blank=()=>({sessions:[],profile:profile.blank(),strategy:strategy.blank(),sensations:[],missed:[],completeWeeks:[]});
 function validatePayload(p){
  if(!exact(p,payloadKeys)||!Array.isArray(p.sessions)||p.sessions.length>3000||!Array.isArray(p.sensations)||p.sensations.length>6000||!Array.isArray(p.missed)||p.missed.length>3000||!Array.isArray(p.completeWeeks)||p.completeWeeks.length>1000)fail('Registres incompatibles');
  // Bound memory use before replay; reject non-JSON values by strict sub-schemas and historical validators.
  const bytes=enc.encode(JSON.stringify(p));if(bytes.length>MAX-1024)fail('Plafond expérimental de sauvegarde');
  profile.replay(p.profile);strategy.replay(p.strategy);
  const c=makeCoach();c.restoreClosed(p.sessions);
  const sessions=new Map(p.sessions.map(s=>[s.id,s]));const keys=new Set();
  for(const s of p.sensations){if(!exact(s,['mode','id','date','phase','fatigue','note'])||s.mode!==MODE||!ident(s.id)||!day(s.date)||!['before','after'].includes(s.phase)||!int(s.fatigue,1,5)||typeof s.note!=='string'||s.note.length>1000||keys.has(s.id+':'+s.phase))fail('Sensation invalide ou dupliquée');
   // This first version only saves notes attached to a closed session; no fabricated association.
   const session=sessions.get(s.id);if(!session||new Date(session.createdAt).toISOString().slice(0,10)!==s.date)fail('Sensation sans séance correspondante');keys.add(s.id+':'+s.phase);
  }
  for(const s of p.missed){if(!exact(s,['mode','id','date','plannedMinutes'])||s.mode!==MODE||!ident(s.id)||!day(s.date)||!int(s.plannedMinutes,1,1440)||sessions.has(s.id))fail('Séance manquée invalide');sessions.set(s.id,s)}
  if(p.completeWeeks.some(w=>!day(w)||new Date(w+'T00:00:00Z').getUTCDay()!==1)||new Set(p.completeWeeks).size!==p.completeWeeks.length)fail('Semaine déclarée invalide');
  // Verify closed-week declarations are not in the future at the time the coach uses them (A05 plan).
  return c;
 }
 function validate(d){if(!exact(d,['schema','mode','revision','payload'])||d.schema!==SCHEMA||d.mode!==MODE||!int(d.revision,0,Number.MAX_SAFE_INTEGER-1))fail('Version de sauvegarde incompatible');return validatePayload(d.payload)}
 const empty=()=>({schema:SCHEMA,mode:MODE,revision:0,payload:blank()});
 function appendOnly(old,next){for(const k of ['sessions','sensations','missed','completeWeeks'])if(!isPrefix(old[k],next[k]))fail('Modification ou suppression d’un acquis refusée');for(const k of ['profile','strategy'])if(!isPrefix(old[k].events,next[k].events))fail('Historique modifié');}
 function open(name){if(!allowed(name))fail('Base réelle ou étrangère interdite');return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let settled=false;r.onupgradeneeded=()=>r.result.createObjectStore('snapshot');r.onsuccess=()=>{if(settled){r.result.close();return}r.result.onversionchange=()=>r.result.close();settled=true;ok(r.result)};r.onerror=()=>{settled=true;no(r.error)};r.onblocked=()=>{settled=true;no(Error('Base bloquée'))}})}
 function checkDb(db){if(!allowed(db?.name)||!db.objectStoreNames.contains('snapshot'))fail('Base non autorisée')}
 function tx(db,write,fn){checkDb(db);return new Promise((ok,no)=>{let t,out,err;try{t=db.transaction('snapshot',write?'readwrite':'readonly');t.oncomplete=()=>ok(clone(out));t.onabort=()=>no(err??t.error??Error('Transaction annulée'));t.onerror=()=>{};const s=t.objectStore('snapshot'),r=s.get('state');r.onsuccess=()=>{try{const d=r.result??empty();out=fn(d,s,t)}catch(e){err=e;t.abort()}}}catch(e){if(t)try{t.abort()}catch{};no(e)}})}
 function read(db){return tx(db,false,d=>{validate(d);return d})}
 function nextState(d,expected,payload){if(!int(expected,0,Number.MAX_SAFE_INTEGER-2))fail('Révision invalide');const next=clone(payload);validatePayload(next);validate(d);if(d.revision!==expected)fail('Révision périmée');appendOnly(d.payload,next);return {schema:SCHEMA,mode:MODE,revision:expected+1,payload:next}}
 function commit(db,expected,payload,{abort=false}={}){const next=clone(payload);validatePayload(next);return tx(db,true,(d,s,t)=>{const v=nextState(d,expected,next);s.put(v,'state');if(abort)t.abort();return v})}
 const tokens=new Map();
 async function seal(d,pass,confirm){if(pass!==confirm)fail('Confirmation différente');const snapshot=clone(d);validate(snapshot);const raw=enc.encode(JSON.stringify(snapshot));if(raw.length>MAX)fail('Sauvegarde trop volumineuse');const head=new Uint8Array(HEADER);head.set(MAGIC);head.set(crypto.getRandomValues(new Uint8Array(28)),8);try{const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:head.slice(24),additionalData:head},await derive(pass,head.slice(8,24)),raw);const b=new Blob([head,cipher],{type:'application/octet-stream'});const verified=await decode(b,pass);if(!same(verified,snapshot))fail('Relecture non conforme');return b}finally{raw.fill(0)}}
 async function backup(db,pass,confirm){return seal(await read(db),pass,confirm)}
 async function decode(blob,pass){if(!(blob instanceof Blob)||blob.size<HEADER+17||blob.size>MAX+HEADER+16)fail('Taille de sauvegarde invalide');const a=new Uint8Array(await blob.arrayBuffer()),h=a.slice(0,HEADER);if(!MAGIC.every((v,i)=>h[i]===v))fail('Format incompatible');let plain;try{plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:h.slice(24),additionalData:h},await derive(pass,h.slice(8,24)),a.slice(HEADER)))}catch{fail('Authentification refusée : phrase incorrecte ou fichier altéré')}try{const d=JSON.parse(dec.decode(plain));validate(d);return d}finally{plain.fill(0)}}
 async function preview(db,blob,pass){const current=await read(db);if(current.revision!==0||!same(current.payload,blank()))fail('Destination non vide : aucune donnée écrasée');const d=await decode(blob,pass);if(tokens.size>=8)fail('Trop d’aperçus ouverts');const token=crypto.randomUUID();tokens.set(token,{db,d});return {token,sourceRevision:d.revision,counts:Object.fromEntries(['sessions','sensations','missed','completeWeeks'].map(k=>[k,d.payload[k].length])),profileEvents:d.payload.profile.events.length,strategyEvents:d.payload.strategy.events.length,mode:MODE}}
 function cancel(token){return tokens.delete(token)}
 function restoredState(current,incoming){validate(current);validate(incoming);if(current.revision!==0||!same(current.payload,blank()))fail('Destination non vide ou modifiée');return {...clone(incoming),revision:Math.max(1,incoming.revision)}}
 async function restore(db,token,confirmed,{abort=false}={}){if(confirmed!==true)fail('Confirmation explicite requise');const e=tokens.get(token);if(!e||e.db!==db)fail('Aperçu absent ou étranger');tokens.delete(token);return tx(db,true,(d,s,t)=>{const next=restoredState(d,e.d);s.put(next,'state');if(abort)t.abort();return next})}
 async function coach(db){return validate(await read(db))}
 function drop(name){if(!allowed(name))fail('Suppression réservée au banc');return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('Suppression bloquée'))})}
 return Object.freeze({blank,empty,validate,validatePayload,nextState,restoredState,seal,decode,open,read,commit,backup,preview,cancel,restore,coach,drop});
}
