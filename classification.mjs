export const labels={road:'Route',indoor:'Home trainer',virtual:'Cyclisme virtuel',unknown:'Indéterminée'};
const key='h5c-classifications';
export function makeClassification(row,type,reason){if(!row?.id||!Object.hasOwn(labels,type))throw Error('Classification invalide');reason=String(reason??'').trim();if(!reason||reason.length>300)throw Error('Justification obligatoire (300 caractères maximum)');return {id:row.id,type,reason,created:new Date().toISOString()};}
export function classifiedReport(report,c){if(!c||!Object.hasOwn(labels,c.type))return report;return {...report,activity:{...report.activity,type:c.type,reason:'manual',original:report.activity?.original??report.activity,justification:c.reason}};}
export function loadClassifications(db){return new Promise((resolve,reject)=>{const q=db.transaction('settings').objectStore('settings').get(key);q.onsuccess=()=>resolve(q.result?.value??{});q.onerror=()=>reject(q.error);});}
export function storeClassification(db,id,value){return new Promise((resolve,reject)=>{const tx=db.transaction('settings','readwrite'),s=tx.objectStore('settings'),q=s.get(key);q.onsuccess=()=>{const v=q.result?.value??{};if(value)v[id]=value;else delete v[id];s.put({id:key,value:v});};tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error??Error('Transaction annulée'));});}

export function effectiveClassifiedRows(rows,classes={}){return rows.map(row=>({...row,report:classifiedReport(row.report,classes[row.id])}));}

export function validateClassifications(value,ids){if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Classifications invalides');for(const [id,c] of Object.entries(value)){if(!ids.has(id)||!c||c.id!==id||!Object.hasOwn(labels,c.type)||typeof c.reason!=='string'||!c.reason.trim()||c.reason.length>300||typeof c.created!=='string'||!Number.isFinite(Date.parse(c.created)))throw Error('Classification sauvegardée invalide');}return value;}
