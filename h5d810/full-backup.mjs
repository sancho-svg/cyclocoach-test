import {encodeBackup,decodeBackup} from './backup.mjs';
import {validateClassifications,classifiedReport} from './classification.mjs';
import {correctedReport,makeCorrection} from './corrections.mjs';
import {backupLinks,realKey,demoKey} from './d63-backup.mjs';
import {activeLinks} from './session-links.mjs';
const correctionKey='h5b-distance-corrections', classKey='h5c-classifications';
const extraKeys=[correctionKey,realKey];
function validateExtras(rides,settings){
 const ids=new Map(rides.map(r=>[r.id,r]));
 const get=k=>settings.find(s=>s.id===k)?.value;
 const corrections=get(correctionKey)??{}, classes=get(classKey)??{};
 if(!corrections||typeof corrections!=='object'||Array.isArray(corrections))throw Error('Corrections invalides');
 for(const [id,c] of Object.entries(corrections)){
  if(!ids.has(id)||!c||c.id!==id||typeof c.created!=='string'||!Number.isFinite(Date.parse(c.created)))throw Error('Correction invalide');
  makeCorrection(ids.get(id),c.km,c.source);
 }
 validateClassifications(classes,new Set(ids.keys()));
 const rows=rides.map(r=>({...r,report:classifiedReport(correctedReport(r.report,corrections[r.id]),classes[r.id])}));
 const links=backupLinks(rows,settings), old=get('sessionLinks')??[];
 if(activeLinks(rows,old).length!==old.length)throw Error('Ancien rapprochement incompatible');
 const used=new Set(old.flatMap(p=>[p.keep,p.other]));
 if(links.some(p=>used.has(p.a)||used.has(p.b)))throw Error('Conflit entre formats de rapprochement');
}
export async function encodeFullBackup(rides,settings){
 const b=JSON.parse(encodeBackup(rides,settings.filter(s=>s.id!==demoKey)));
 b.version=2;
 const text=JSON.stringify(b);
 await decodeFullBackup(text);
 return text;
}
export async function decodeFullBackup(text){
 const b=JSON.parse(text);
 if(!b||b.format!=='CycloCoach'||![1,2].includes(b.version)||!Array.isArray(b.settings)||!Array.isArray(b.rides)||typeof b.created!=='string'||!Number.isFinite(Date.parse(b.created)))throw Error('Sauvegarde complète incompatible');
 if(b.version===1&&b.settings.some(s=>extraKeys.includes(s?.id)))throw Error('Paramètres V2 dans une sauvegarde V1');
 const seen=new Set();
 for(const s of b.settings){if(!s||typeof s.id!=='string'||seen.has(s.id)||s.id===demoKey||!s.value||typeof s.value!=='object')throw Error('Paramètres invalides');seen.add(s.id);}
 const data=await decodeBackup(JSON.stringify({...b,version:1,settings:b.settings.filter(s=>!extraKeys.includes(s.id))}));
 data.settings.push(...b.settings.filter(s=>extraKeys.includes(s.id)));
 validateExtras(data.rides,data.settings);
 return data;
}
