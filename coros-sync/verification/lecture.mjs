// No fetch, no writes. Read the selected generation independently of live FIT storage.
import {readSeed} from '../../banc-r9m-import/import.mjs';
import {openDB as current,inspect,snapshot} from '../../banc-r9k-storage/store.mjs';
import {openDB as saved,read,validate} from '../../banc-r9p-generations/generations.mjs';
import {previewFIT} from '../../banc-r9l-direct/reader.mjs';
import {sourceIdentity} from '../../banc-r9a-contexte/context.mjs';
import {compareCopies} from './bilan.mjs';
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const guard=(x,code)=>{if(!x)throw Error(code)};
async function use(open,job){
 const db=await open();try{return await job(db)}finally{db.close()}
}
export async function verifyLatest(progress=()=>{}){
 progress('HISTORIQUE');
 const seed=await readSeed();
 const live=await use(current,db=>inspect(db,seed));
 guard(live.head&&live.files.length>0&&live.files.length===live.head.count,'HISTORIQUE');
 progress('SAUVEGARDE');
 const copy=await validate(await use(saved,read));
 const g=copy.meta.generations.at(-1);
 guard(eq(live.head.catalog,g.catalog)&&eq(live.head.base,copy.meta.base)&&g.count===live.head.count,'DECALAGE');
 const row=live.catalog.rows.at(-1);
 guard(copy.catalog.rows.at(-1)?.id===row.id,'COPIE');
 progress('COPIE');
 const stats=await compareCopies(await live.files.at(-1).arrayBuffer(),await copy.files.at(-1).arrayBuffer(),row.id);
 progress('DOUBLON');
 const result=await previewFIT(seed,live,copy.files.at(-1));
 guard(result.status==='already-represented'&&result.added===0&&result.persisted===false&&result.before===result.after,'DOUBLON');
 const hits=live.catalog.manifest.activities.filter(a=>a.primary.id===row.id||a.alternate?.id===row.id);
 guard(hits.length===1&&hits[0].kind===stats.kind,'DOUBLON');
 progress('STABILITE');
 guard(eq(sourceIdentity(seed),sourceIdentity(await readSeed()))&&eq(live.head,(await use(current,snapshot)).head)&&
       eq(copy.meta,(await use(saved,read)).meta),'MODIFIE');
 return stats;
}
