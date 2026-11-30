import {advanced} from './advanced.mjs';
import {validateGrid} from './grid-history.mjs';
export const revision='v034-h3';
export function migrateRow(row,profile){if(row.analysisRevision===revision)return row;const targets=row.report?.bands?.map(b=>b.target);return {...row,report:advanced(row.buffer,profile,targets?validateGrid(targets):undefined),analysisRevision:revision};}
export async function migrateStored(db,rows,profile){const failures=[];const result=[];for(const row of rows){try{const next=migrateRow(row,profile);if(next!==row)await new Promise((ok,fail)=>{const tx=db.transaction('rides','readwrite');tx.oncomplete=ok;tx.onabort=()=>fail(tx.error||Error('Migration annulée'));tx.objectStore('rides').put(next);});result.push(next);}catch(e){failures.push({id:row.id,error:e.message});result.push(row);}}return {rows:result,failures};}
