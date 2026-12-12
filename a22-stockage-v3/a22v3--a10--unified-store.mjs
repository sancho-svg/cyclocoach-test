// A10 isolated simulation. No migration of real databases or network access.
const MODE='simulation', SCHEMA=1, MAX=48*1024*1024;
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true}),clone=structuredClone,fail=m=>{throw Error(m)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b), exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join()===k.slice().sort().join();
const rev=x=>Number.isSafeInteger(x)&&x>=0&&x<Number.MAX_SAFE_INTEGER;
// IDB accepts values that JSON cannot preserve; refuse them before comparing or sealing.
function strictJSON(x,depth=0){if(depth>64)fail('Document trop profond');if(x===null||typeof x==='string'||typeof x==='boolean')return; if(typeof x==='number'&&Number.isFinite(x))return;if(Array.isArray(x)){if(Object.keys(x).length!==x.length)fail('Tableau non JSON');for(let i=0;i<x.length;i++){if(!Object.hasOwn(x,i))fail('Tableau non JSON');strictJSON(x[i],depth+1)}return;}if(x&&Object.getPrototypeOf(x)===Object.prototype){for(const v of Object.values(x))strictJSON(v,depth+1);return;}fail('Valeur non JSON');}
const nameOk=x=>typeof x==='string'&&/^cyclocoach\.a10\.test\.[a-zA-Z0-9-]{1,80}$/.test(x);
const MAGIC=enc.encode('CCAS1001'),HEADER=36;
async function key(pass,salt){if(typeof pass!=='string'||pass.length<16||pass.length>1024)fail('Phrase secrète de 16 à 1024 caractères requise');const raw=enc.encode(pass);try{return await crypto.subtle.deriveKey({name:'PBKDF2',salt,hash:'SHA-256',iterations:600000},await crypto.subtle.importKey('raw',raw,'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}finally{raw.fill(0)}}
export function createUnifiedStore({mode,common,registry,qualification}={}){
 if(mode!==MODE||!common?.validate||!registry?.inspect||!qualification?.analyzeRegister)fail('Moteurs fictifs explicites requis');
 const empty=()=>({schema:SCHEMA,mode:MODE,revision:0,common:common.empty(),registry:registry.blank()});
 async function validate(d){if(!exact(d,['schema','mode','revision','common','registry'])||d.schema!==SCHEMA||d.mode!==MODE||!rev(d.revision))fail('Document commun incompatible');
  strictJSON(d);if(enc.encode(JSON.stringify(d)).length>MAX)fail('Plafond expérimental A10');
  common.validate(d.common);const p=await registry.inspect(d.registry);
  const local=d.registry.events.filter(e=>e.kind==='local').map(e=>e.doc);
  if(!same(local,d.common.payload.sessions))fail('Divergence des séances locales entre A06 et A08');
  if(d.revision===0&&!same(d,empty()))fail('Révision initiale incohérente');
  return p;
 }
 // An explicit one-time import into an empty simulation document. Never writes historical databases.
 async function combine(c,r){const d={schema:SCHEMA,mode:MODE,revision:1,common:clone(c),registry:clone(r)};await validate(d);return d}
 async function migrateCommon(c){const snapshot=clone(c);common.validate(snapshot);let r=registry.blank();for(const doc of snapshot.payload.sessions){r=(await registry.transition(r,r.revision,{mode:MODE,kind:'local',doc})).document}return combine(snapshot,r)}
 async function advance(d,expected,action){const base=clone(d),a=clone(action);await validate(base);if(!rev(expected)||expected!==base.revision||!rev(expected+1))fail('Révision périmée');if(a?.mode!==MODE)fail('Action réelle interdite');let c=base.common,r=base.registry,status='added';
  if(a.kind==='common'){
   if(!same(a.payload?.sessions,c.payload.sessions))fail('Utiliser une action locale atomique');c=common.nextState(c,c.revision,a.payload);
  }else{
   const next=await registry.transition(r,r.revision,a);if(next.status==='duplicate')return {status:'duplicate',document:base,id:next.id};r=next.document;
   if(a.kind==='local')c=common.nextState(c,c.revision,{...c.payload,sessions:[...c.payload.sessions,a.doc]});
  }
  const next={...base,revision:expected+1,common:c,registry:r};await validate(next);return {status,document:next};
 }
 async function analyze(d,request=null){const s=clone(d);await validate(s);const p=s.common.payload;const req=request===null?null:{...clone(request),missed:clone(p.missed),completeWeeks:clone(p.completeWeeks),profileDoc:clone(p.profile)};return {consolidated:await registry.analyze(s.registry,req),qualified:await qualification.analyzeRegister(registry,s.registry),commonAnalysis:common.validate(s.common).analysis(),mode:MODE,activated:false,gridChangeAllowed:false};}
 async function seal(d,pass,confirm){if(pass!==confirm)fail('Confirmation différente');const s=clone(d);await validate(s);const raw=enc.encode(JSON.stringify(s)),head=new Uint8Array(HEADER);head.set(MAGIC);head.set(crypto.getRandomValues(new Uint8Array(28)),8);try{const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:head.slice(24),additionalData:head},await key(pass,head.slice(8,24)),raw);const b=new Blob([head,cipher],{type:'application/octet-stream'});if(!same(await decode(b,pass),s))fail('Relecture non conforme');return b}finally{raw.fill(0)}}
 async function decode(b,pass){if(!(b instanceof Blob)||b.size<HEADER+17||b.size>MAX+HEADER+16)fail('Taille de sauvegarde invalide');const a=new Uint8Array(await b.arrayBuffer()),h=a.slice(0,HEADER);if(!MAGIC.every((v,i)=>h[i]===v))fail('Format incompatible');let raw;try{raw=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:h.slice(24),additionalData:h},await key(pass,h.slice(8,24)),a.slice(HEADER)))}catch{fail('Authentification refusée')}try{const d=JSON.parse(dec.decode(raw));await validate(d);return d}finally{raw.fill(0)}}
 async function restoredState(current,incoming){const c=clone(current),i=clone(incoming);await validate(c);await validate(i);if(!same(c,empty()))fail('Destination non vide ou modifiée');return {...i,revision:Math.max(1,i.revision)}}
 // In IDB the async validation is performed outside the write transaction. The exact previously read snapshot is compared again INSIDE the transaction; no await in on-success.
 function open(name){if(!nameOk(name))fail('Base réelle ou étrangère interdite');return new Promise((ok,no)=>{const r=indexedDB.open(name,1);let settled=false;r.onupgradeneeded=()=>r.result.createObjectStore('snapshot');r.onsuccess=()=>{if(settled){r.result.close();return}settled=true;r.result.onversionchange=()=>r.result.close();ok(r.result)};r.onerror=()=>{settled=true;no(r.error)};r.onblocked=()=>{settled=true;no(Error('Base bloquée'))}})}
 function transaction(db,write,fn){if(!nameOk(db?.name)||!db.objectStoreNames.contains('snapshot'))fail('Base non autorisée');return new Promise((ok,no)=>{let t,out,err;try{t=db.transaction('snapshot',write?'readwrite':'readonly');t.oncomplete=()=>ok(clone(out));t.onabort=()=>no(err??t.error??Error('Transaction annulée'));t.onerror=()=>{};const s=t.objectStore('snapshot'),r=s.get('state');r.onsuccess=()=>{try{out=fn(r.result??empty(),s,t)}catch(e){err=e;t.abort()}}}catch(e){if(t)try{t.abort()}catch{};no(e)}})}
 async function read(db){const d=await transaction(db,false,x=>x);await validate(d);return d}
 function cas(db,base,next,{abort=false}={}){return transaction(db,true,(d,s,t)=>{strictJSON(d);if(!same(d,base))fail('Destination modifiée depuis lecture');s.put(next,'state');if(abort)t.abort();return next})}
 async function commit(db,expected,action,options){const a=clone(action),opt=clone(options);const base=await read(db),r=await advance(base,expected,a);if(r.status==='duplicate'){await transaction(db,false,d=>{strictJSON(d);if(!same(d,base))fail('Destination modifiée depuis lecture');return true});return r}return {...r,document:await cas(db,base,r.document,opt)}}
 const previews=new Map();
 async function preview(db,blob,pass){const base=await read(db);if(!same(base,empty()))fail('Destination non vide');const incoming=await decode(blob,pass),next=await restoredState(base,incoming);if(previews.size>=8)fail('Trop d’aperçus ouverts');const token=crypto.randomUUID();previews.set(token,{db,base,next});const p=await validate(next);return {token,mode:MODE,sourceRevision:incoming.revision,localSessions:next.common.payload.sessions.length,rawCount:p.rawCount,uniqueCount:p.uniqueCount,links:p.links.length,rejections:p.rejections.length};}
 async function restore(db,token,confirmed,options){if(confirmed!==true)fail('Confirmation explicite requise');const p=previews.get(token);if(!p||p.db!==db)fail('Aperçu absent ou étranger');previews.delete(token);return cas(db,p.base,p.next,options)}
 const cancel=token=>previews.delete(token);
 return Object.freeze({empty,validate,combine,migrateCommon,advance,analyze,seal,decode,restoredState,open,read,commit,preview,restore,cancel,backup:async(db,p,c)=>seal(await read(db),p,c)});
}
