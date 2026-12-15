import {checkLedger,reconcile} from '../banc-r10o-local-confirmations/ledger.mjs';
function canonicalLedger(l){
 checkLedger(l);
 const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===[...k].sort().join('|');
 if(!keys(l,['schema','zone','revision','records'])||l.records.some(r=>!keys(r,['date','confirmedAsOf','base','tokens','attestation'])))throw Error('Champs inconnus dans le journal');
 const result=JSON.stringify({schema:l.schema,zone:l.zone,revision:l.revision,records:l.records.map(r=>({date:r.date,confirmedAsOf:r.confirmedAsOf,base:[...r.base],tokens:[...r.tokens],attestation:r.attestation}))});
 if(result.length>8000000)throw Error('Journal trop volumineux');
 return result;
}
function classifyBackup(saved,current,snapshot){
 const a=canonicalLedger(saved),b=canonicalLedger(current),r=reconcile(saved,snapshot);
 return {sameContent:a===b,savedRecords:saved.records.length,currentRecords:current.records.length,validDays:r.valid.length,staleDays:r.stale.length,restoreAuthorized:false,historyModified:false};
}
async function digest(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('')}
async function encodeBackup(l){const payload=canonicalLedger(l);return JSON.stringify({schema:'R10P-calendar-backup-v1',payload,sha256:await digest(payload)})}
async function decodeBackup(text){
 if(typeof text!=='string'||text.length>16000000)throw Error('Sauvegarde trop volumineuse');
 const o=JSON.parse(text);
 if(!o||Object.keys(o).sort().join('|')!=='payload|schema|sha256'||o.schema!=='R10P-calendar-backup-v1'||typeof o.payload!=='string'||o.payload.length>8000000||typeof o.sha256!=='string'||!/^[a-f0-9]{64}$/.test(o.sha256)||await digest(o.payload)!==o.sha256)throw Error('Intégrité de la sauvegarde non vérifiée');
 const l=JSON.parse(o.payload);if(canonicalLedger(l)!==o.payload)throw Error('Journal non canonique');
 return l;
}
export {canonicalLedger,classifyBackup,encodeBackup,decodeBackup};
