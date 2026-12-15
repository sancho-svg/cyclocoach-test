// R10X — local pilot ledger. Explicit observations only; never edits FIT or activates training.
import {validateTrials} from './solutions.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const schema='R10X-solutions-ledger-v1',REAL='cyclocoach-r10x-solutions-pilot-v1',PREFIX='cyclocoach-r10x-fixture-';
const ck=(x,m)=>{if(!x)throw Error(m)};
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===k;
const clone=x=>JSON.parse(JSON.stringify(x));
const stamp=r=>JSON.stringify([r.date,r.action,r.context.environment,r.context.goal,r.context.terrain]);
export function emptyLedger(){return {schema,revision:0,records:[]}}
export function validateLedger(l,now){
 ck(Number.isSafeInteger(now)&&now>=0&&keys(l,'records|revision|schema')&&l.schema===schema&&Number.isSafeInteger(l.revision)&&l.revision>=0&&Array.isArray(l.records)&&l.records.length<=10000&&l.revision>=l.records.length,'Registre ou horloge invalide');
 validateTrials(l.records,localDay(now));
 const seen=new Set();let prior='';
 for(const r of l.records){const k=stamp(r);ck(!seen.has(k)&&r.id>prior,'Observation dupliquée ou ordre invalide');seen.add(k);prior=r.id}
 return l;
}
export function addTrial(l,cmd,now){
 validateLedger(l,now);
 ck(keys(cmd,'expectedRevision|explicit|record')&&cmd.explicit===true&&cmd.expectedRevision===l.revision,'Confirmation ou révision invalide');
 validateTrials([cmd.record],localDay(now));
 const r=cmd.record;
 const old=l.records.find(x=>x.id===r.id);
 // Exact duplicate is harmless if the caller has the current revision.
 if(old){ck(stamp(old)===stamp(r)&&old.outcome===r.outcome&&old.quality===r.quality,'Identifiant déjà utilisé');return l}
 ck(!l.records.some(x=>stamp(x)===stamp(r)),'Une observation existe déjà pour cette piste, date et contexte');
 ck(l.revision<Number.MAX_SAFE_INTEGER,'Révision saturée');
 return validateLedger({schema,revision:l.revision+1,records:[...l.records.map(clone),clone(r)].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)},now);
}
export function backupText(l,now){
 validateLedger(l,now);
 const records=l.records.map(r=>({id:r.id,action:r.action,date:r.date,context:{environment:r.context.environment,goal:r.context.goal,terrain:r.context.terrain},outcome:r.outcome,quality:r.quality}));
 return JSON.stringify({schema,revision:l.revision,records});
}
async function hash(s){ck(globalThis.crypto?.subtle,'SHA-256 indisponible');const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('')}
export async function encodeBackup(l,now){const payload=backupText(l,now);return JSON.stringify({schema:'R10X-solutions-backup-v1',payload,sha256:await hash(payload)})}
export async function decodeBackup(s,now){
 ck(typeof s==='string'&&s.length<=16000000,'Sauvegarde invalide');const b=JSON.parse(s);
 ck(keys(b,'payload|schema|sha256')&&b.schema==='R10X-solutions-backup-v1'&&typeof b.payload==='string'&&b.payload.length<=8000000&&typeof b.sha256==='string'&&/^[a-f0-9]{64}$/.test(b.sha256),'Format de sauvegarde invalide');
 ck(await hash(b.payload)===b.sha256,'Empreinte invalide');
 const l=JSON.parse(b.payload);ck(backupText(l,now)===b.payload,'Sauvegarde non canonique');return l;
}
export function restoreEmpty(l,saved,cmd,now){
 validateLedger(l,now);validateLedger(saved,now);
 ck(keys(cmd,'expectedRevision|explicit')&&cmd.explicit===true&&cmd.expectedRevision===l.revision,'Restauration non confirmée');
 if(backupText(l,now)===backupText(saved,now))return l;
 ck(l.revision===0&&l.records.length===0&&saved.records.length>0,'Restauration refusée : base non vierge ou sauvegarde vide');
 return clone(saved);
}
function guard(name){ck(typeof name==='string'&&(name===REAL||/^cyclocoach-r10x-fixture-[A-Za-z0-9_-]{1,100}$/.test(name)),'Base interdite')}
export function openLedger(name=REAL){guard(name);return new Promise((ok,no)=>{
 const r=indexedDB.open(name,1);let failed=false;
 r.onupgradeneeded=()=>r.result.createObjectStore('ledger');
 r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();if(failed)db.close();else ok(db)};
 r.onerror=()=>no(Error('Ouverture refusée'));r.onblocked=()=>{failed=true;no(Error('Base occupée'))};
})}
export function readLedger(db,now=Date.now()){guard(db.name);return new Promise((ok,no)=>{
 const tx=db.transaction('ledger','readonly'),r=tx.objectStore('ledger').get('head');let l;
 r.onsuccess=()=>{try{l=validateLedger(r.result??emptyLedger(),now)}catch{tx.abort()}};
 tx.oncomplete=()=>ok(l);tx.onabort=tx.onerror=()=>no(Error('Lecture refusée'));
})}
function write(db,apply,{active=()=>true,now=()=>Date.now(),abortForTest=false}={}){
 guard(db.name);ck(!abortForTest||db.name.startsWith(PREFIX),'Simulation d’annulation interdite sur base réelle');
 return new Promise((ok,no)=>{
  const tx=db.transaction('ledger','readwrite'),st=tx.objectStore('ledger'),r=st.get('head');let result;
  tx.oncomplete=()=>ok(result);tx.onabort=tx.onerror=()=>no(Error('Transaction refusée ou annulée'));
  r.onsuccess=()=>{try{if(!active()||abortForTest){tx.abort();return}
   const at=now(),old=validateLedger(r.result??emptyLedger(),at);result=apply(old,at);
   if(!active()){tx.abort();return}if(result!==old)st.put(result,'head');
  }catch{try{tx.abort()}catch{}}};
 });
}
export function saveTrial(db,cmd,options){const copy=clone(cmd);return write(db,(l,at)=>addTrial(l,copy,at),options)}
export async function restoreBackup(db,s,cmd,options={}){
 guard(db.name);const copy=clone(cmd),active=options.active??(()=>true),now=options.now??(()=>Date.now());
 ck(active(),'Restauration interrompue');const saved=await decodeBackup(s,now());ck(active(),'Restauration interrompue');
 return write(db,(l,at)=>restoreEmpty(l,saved,copy,at),options);
}
export function dropFixture(name){guard(name);ck(name.startsWith(PREFIX),'Suppression réelle interdite');return new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=()=>ok();r.onerror=r.onblocked=()=>no(Error('Nettoyage refusé'))})}
export {REAL,PREFIX};
