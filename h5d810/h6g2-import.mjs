import {advanced} from './advanced.mjs';
import {fitHash} from './bulk-import.mjs';
import {DB,PROFILE,validateStructure} from './h6g2-preflight.mjs';
import {sameActivity,indoorPair} from './dedup.mjs';
export function crc16(bytes){let crc=0;for(const x of bytes){crc^=x;for(let j=0;j<8;j++)crc=(crc&1)?(crc>>>1)^0xa001:crc>>>1;}return crc;}
export function checkCRC(b){const a=new Uint8Array(b),v=new DataView(b);if(a.length<14)throw Error('FIT trop court');const h=a[0];if(![12,14].includes(h)||h+v.getUint32(4,true)+2!==a.length)throw Error('Longueur FIT invalide');if(h===14&&v.getUint16(12,true)!==0&&crc16(a.subarray(0,12))!==v.getUint16(12,true))throw Error('CRC en-tête invalide');if(crc16(a.subarray(0,-2))!==v.getUint16(a.length-2,true))throw Error('CRC fichier invalide');return true;}
function openExisting(){return new Promise((ok,fail)=>{const q=indexedDB.open(DB,1);q.onupgradeneeded=()=>q.transaction.abort();q.onerror=()=>fail(Error('Candidate existante inaccessible'));q.onblocked=()=>fail(Error('Candidate occupée'));q.onsuccess=()=>ok(q.result);});}
function profileOf(p){const v=p?.value??PROFILE;if(Object.keys(PROFILE).some(k=>v[k]!==PROFILE[k]))throw Error('Profil incompatible');return v;}
function meta(row){return {id:row.id,report:{date:row.report?.date,activity:row.report?.activity,summary:row.report?.summary}};}
function overlap(a,b){const x=a.report,y=b.report,s=x?.summary,t=y?.summary,da=Date.parse(x?.date),db=Date.parse(y?.date);if(![da,db,s?.seconds,t?.seconds].every(Number.isFinite))return false;const ea=da+1000*(Number.isFinite(s.elapsed)?s.elapsed:s.seconds),eb=db+1000*(Number.isFinite(t.elapsed)?t.elapsed:t.seconds);return Math.abs(da-db)<=180000||Math.min(ea,eb)>Math.max(da,db);}
function conflict(rows,row){return rows.some(x=>sameActivity(x,row)||indoorPair(x,row)||overlap(x,row));}
function fingerprint(rows){return JSON.stringify(rows.map(meta).sort((a,b)=>a.id.localeCompare(b.id)));}
export async function inspectFiles(files,rows,profile=PROFILE,now=Date.now()){
 if(!files.length||files.length>5||files.reduce((n,f)=>n+f.size,0)>64*1024*1024)throw Error('Sélection pilote : 1 à 5 FIT, 64 Mio au total maximum');
 const known=[...rows],seen=new Set(),pending=[],details=[];
 for(const f of files){const o={nom:f.name,statut:'refusé'};try{if(!/\.fit$/i.test(f.name)||f.size<14||f.size>32*1024*1024)throw Error('Extension ou taille FIT invalide');const buffer=await f.arrayBuffer(),id=await fitHash(buffer);o.sha256=id;if(seen.has(id)){o.statut='doublon sélection';}else if(rows.some(r=>r.id===id)){o.statut='doublon base';}else{checkCRC(buffer);validateStructure(buffer);const report=advanced(buffer,profile),s=report.summary,start=Date.parse(report.date);if(!Number.isFinite(start)||!Number.isFinite(s.seconds)||s.seconds<=0||!Number.isFinite(s.elapsed)||s.elapsed<s.seconds||start+s.elapsed*1000>now+60000)throw Error('Activité terminée et durée cohérente requises');if(!['road','indoor','virtual'].includes(report.activity.type))throw Error('Type cycliste à confirmer');const row={id,buffer,report};Object.assign(o,{date:report.date,type:report.activity.type,km:s.km,minutes:s.seconds/60});if(conflict(known,row))o.statut='rapprochement bloqué';else{o.statut='nouveau admissible';pending.push(row);known.push(meta(row));}}seen.add(id);}catch(e){o.motif=e.message;}details.push(o);}
 return {pending,details};
}
function readRows(db){return new Promise((ok,fail)=>{const tx=db.transaction(['rides','settings'],'readonly'),rows=[],q=tx.objectStore('rides').openCursor(),p=tx.objectStore('settings').get('profile');q.onsuccess=()=>{const c=q.result;if(c){rows.push(meta(c.value));c.continue();}};tx.oncomplete=()=>{try{ok({rows,profile:profileOf(p.result)});}catch(e){fail(e);}};tx.onabort=()=>fail(tx.error||Error('Lecture annulée'));});}
// Only add(), never put(), delete() or clear(). All selected new rows commit together.
function atomicAdd(db,expected,pending){return new Promise((ok,fail)=>{const tx=db.transaction(['rides','settings'],'readwrite'),store=tx.objectStore('rides'),rows=[],p=tx.objectStore('settings').get('profile'),q=store.openCursor();let reason;const stop=e=>{reason=e;try{tx.abort();}catch{}};tx.onabort=()=>fail(reason||tx.error||Error('Import annulé'));tx.oncomplete=()=>ok({ajoutes:pending.length,baseAvant:rows.length,baseApres:rows.length+pending.length});q.onsuccess=()=>{try{const c=q.result;if(c){rows.push(meta(c.value));c.continue();return;}profileOf(p.result);if(fingerprint(rows)!==fingerprint(expected))throw Error('Base modifiée depuis le contrôle : recommencer');for(const row of pending){if(rows.some(r=>r.id===row.id)||conflict(rows,row))throw Error('Doublon ou rapprochement : lot annulé');store.add(row);rows.push(meta(row));}rows.splice(rows.length-pending.length,pending.length);}catch(e){stop(e);}};});}
async function locked(fn){if(!navigator.locks)throw Error('Verrou inter-onglets indisponible');return navigator.locks.request(DB,{ifAvailable:true},async lock=>{if(!lock)throw Error('Candidate occupée : fermer le banc et les autres imports');const db=await openExisting();try{return await fn(db);}finally{db.close();}});}
export async function inspectLocal(files){return locked(async db=>{const {rows,profile}=await readRows(db);const r=await inspectFiles(files,rows,profile);return {baseAvant:rows.length,details:r.details,admissibles:r.pending.length,signature:fingerprint(rows)};});}
async function commitChecked(db,files,preview){const {rows,profile}=await readRows(db);if(fingerprint(rows)!==preview.signature)throw Error('Base modifiée depuis le contrôle');const r=await inspectFiles(files,rows,profile);if(JSON.stringify(r.details)!==JSON.stringify(preview.details))throw Error('Sélection modifiée depuis le contrôle');if(!r.pending.length||r.details.some(x=>x.statut!=='nouveau admissible'))throw Error('Lot non admissible : sélectionner uniquement les nouveaux FIT');return atomicAdd(db,rows,r.pending);}
export async function commitLocal(files,preview){return locked(db=>commitChecked(db,files,preview));}
// Test-only entry point: never accepts a database name or a handle from the caller.
export async function runIsolatedTests({a,b,c,near,bad,truncated,nonCycling}){
 const name='CycloCoach-H6G2C-TEST-'+crypto.randomUUID();let db,cleanup=false;const tests=[];
 const assert=(nom,condition)=>{tests.push({nom,ok:!!condition});if(!condition)throw Error(nom);};
 const reject=async(fn,pattern)=>{try{await fn();return false;}catch(e){return pattern.test(e.message);}};
 const preview=async files=>{const {rows,profile}=await readRows(db),r=await inspectFiles(files,rows,profile);return {...r,signature:fingerprint(rows)};};
 const contents=()=>new Promise((ok,fail)=>{const tx=db.transaction('rides','readonly'),q=tx.objectStore('rides').getAll();tx.oncomplete=()=>ok(q.result);tx.onabort=()=>fail(tx.error);});
 const snapshot=async()=>JSON.stringify((await contents()).map(r=>({id:r.id,bytes:Array.from(new Uint8Array(r.buffer)),report:r.report})));
 let error=null;
 try{
 db=await new Promise((ok,fail)=>{const q=indexedDB.open(name,1);q.onupgradeneeded=()=>{q.result.createObjectStore('rides',{keyPath:'id'});q.result.createObjectStore('settings',{keyPath:'id'});};q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);q.onblocked=()=>fail(Error('Base fictive occupée'));});
 assert('Base fictive vide', (await contents()).length===0);
 const first=await preview([a]);assert('FIT synthétique admissible',first.details[0].statut==='nouveau admissible');
 const initial=await commitChecked(db,[a],first);assert('Premier ajout réel IndexedDB',initial.ajoutes===1&&initial.baseAvant===0&&initial.baseApres===1);
 const before=await snapshot();
 const renamed=new File([await a.arrayBuffer()],'renomme.fit');const duplicate=await preview([renamed]);assert('Doublon strict renommé détecté',duplicate.details[0].statut==='doublon base');
 assert('Doublon strict refusé à la confirmation',await reject(()=>commitChecked(db,[renamed],duplicate),/Lot non admissible/));
 const repeated=await preview([b,b]);assert('Doublon dans le lot détecté',repeated.details[1].statut==='doublon sélection');
 assert('Lot mixte refusé sans ajout partiel',await reject(()=>commitChecked(db,[b,b],repeated),/Lot non admissible/));
 const close=await preview([near]);assert('Chevauchement sous empreinte différente bloqué',close.details[0].statut==='rapprochement bloqué');
 const corrupt=await preview([bad]);assert('CRC fichier corrompu refusé',corrupt.details[0].statut==='refusé'&&/CRC/.test(corrupt.details[0].motif));
 const short=await preview([truncated]);assert('Fichier tronqué refusé',short.details[0].statut==='refusé');
 const other=await preview([nonCycling]);assert('Activité non cycliste refusée',other.details[0].statut==='refusé');
 assert('Aucun changement après les refus',await snapshot()===before);
 const next=await preview([b]);assert('Sélection changée après contrôle refusée',await reject(()=>commitChecked(db,[c],next),/Sélection modifiée/));
 const rows=(await readRows(db)).rows;
 assert('Collision tardive : transaction annulée',await reject(()=>atomicAdd(db,rows,[next.pending[0],next.pending[0]]),/Doublon ou rapprochement/));
 assert('Premier ajout du lot annulé, original intact',await snapshot()===before);
 const stale=await preview([c]);const done=await commitChecked(db,[b],next);assert('Second ajout réel sans remplacement',done.ajoutes===1&&done.baseAvant===1&&done.baseApres===2);
 assert('Précontrôle périmé refusé',await reject(()=>commitChecked(db,[c],stale),/Base modifiée/));
 assert('Conflit transactionnel sur inventaire périmé',await reject(()=>atomicAdd(db,rows,stale.pending),/Base modifiée/));
 const stored=await contents();const original=stored.find(r=>r.id===first.pending[0].id);assert('Original conservé octet pour octet et rapport intact',JSON.stringify({id:original.id,bytes:Array.from(new Uint8Array(original.buffer)),report:original.report})===JSON.stringify(JSON.parse(before)[0]));
 assert('Deux fichiers seulement, empreintes vérifiées',(stored.length===2)&&(await Promise.all(stored.map(async r=>await fitHash(r.buffer)===r.id))).every(Boolean));
 db.close();db=null;db=await new Promise((ok,fail)=>{const q=indexedDB.open(name,1);q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);q.onupgradeneeded=()=>q.transaction.abort();});
 assert('Persistance après fermeture et réouverture',(await contents()).length===2);
 }catch(e){error=String(e.message||e);}finally{db?.close();try{cleanup=await new Promise((ok,fail)=>{const q=indexedDB.deleteDatabase(name);q.onsuccess=()=>ok(true);q.onerror=()=>fail(q.error);q.onblocked=()=>fail(Error('Nettoyage bloqué'));});}catch(e){error=error||String(e.message||e);}}
 return {baseFictive:name,tests,passes:tests.filter(t=>t.ok).length,total:21,nettoyage:cleanup,erreur:error};
}
