import {backupLinks,realKey} from './d63-backup.mjs';
import {classifiedReport} from './classification.mjs';
import {correctedReport} from './corrections.mjs';
export function prepareRestore(text,rides,settings){
 const b=JSON.parse(text);
 if(!b||b.format!=='CycloCoach-link-backup'||b.version!==1||!Array.isArray(b.links)||typeof b.created!=='string'||!Number.isFinite(Date.parse(b.created)))throw Error('Sauvegarde incompatible');
 const c=settings.find(s=>s.id==='h5c-classifications')?.value??{},d=settings.find(s=>s.id==='h5b-distance-corrections')?.value??{};
 const rows=rides.map(r=>({id:r.id,report:classifiedReport(correctedReport(r.report,d[r.id]),c[r.id])}));
 return backupLinks(rows,[{id:realKey,value:b.links}]);
}
export function restoreLinks(db,text){return new Promise((resolve,reject)=>{
 const tx=db.transaction(['rides','settings'],'readwrite'),s=tx.objectStore('settings'),r=tx.objectStore('rides').getAll(),q=s.getAll();let cause,links;
 tx.oncomplete=()=>resolve(links.length);tx.onabort=()=>reject(cause??tx.error??Error('Restauration annulée'));
 q.onsuccess=r.onsuccess=()=>{if(q.readyState!=='done'||r.readyState!=='done')return;try{links=prepareRestore(text,r.result,q.result);s.put({id:realKey,value:links});}catch(e){cause=e;tx.abort();}};
});}
