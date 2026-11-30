import {indoorPair} from './d57-dedup.mjs';
export const realKey='h5d2-real-links', demoKey='h5d2-demo-links';
export function backupLinks(rows,settings){
 const byId=new Map(rows.map(r=>[r.id,r]));
 if(byId.size!==rows.length)throw Error('Identifiants dupliqués');
 const entries=settings.filter(s=>s.id===realKey);
 if(entries.length>1)throw Error('Paramètres de liens dupliqués');
 const links=entries.length?entries[0].value:[];
 if(!Array.isArray(links))throw Error('Liens invalides');
 const used=new Set();
 for(const l of links){
 if(!l||typeof l.a!=='string'||typeof l.b!=='string'||l.a===l.b||used.has(l.a)||used.has(l.b)||!byId.has(l.a)||!byId.has(l.b)||typeof l.reason!=='string'||!l.reason.trim()||l.reason.length>300||typeof l.created!=='string'||!Number.isFinite(Date.parse(l.created))||!indoorPair(byId.get(l.a),byId.get(l.b)))throw Error('Rapprochement invalide ou incompatible');
 used.add(l.a);used.add(l.b);
 }
 return structuredClone(links);
}
export function linkSnapshot(db){return new Promise((resolve,reject)=>{const tx=db.transaction(['rides','settings'],'readonly');const r=tx.objectStore('rides').getAll(),s=tx.objectStore('settings').getAll();tx.oncomplete=()=>resolve({rides:r.result,settings:s.result});tx.onabort=tx.onerror=()=>reject(tx.error??Error('Lecture impossible'));});}
export function encodeLinkBackup(rows,settings){return JSON.stringify({format:'CycloCoach-link-backup',version:1,created:new Date().toISOString(),links:backupLinks(rows,settings)},null,2);}
