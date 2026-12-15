import {runTests as prior} from '../banc-r9o-recovery/tests.mjs';
import {seal} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {DB_NAME,PREFIX,KEEP,openDB,read,validate,save,select,dropFixture} from './generations.mjs';
const a='a'.repeat(64),b='b'.repeat(64);
function manifest(ids=[]){return {schema:'R8F-private-manifest-v1',activities:[{id:a,kind:'road',primary:{source:'cyclocoach',id:a},alternate:{source:'coros',id:b},proof:'records'},...ids.map(id=>({id,kind:'road',primary:{source:'coros',id},alternate:null,proof:'coros-only'}))],plan:{schema:'R8D-migration-plan-v1',planReviewable:true,reservations:0,overlappingEntries:0,unqualifiedIntervals:0,legacyOnly:0,plannedActivityEntries:1+ids.length,typeCounts:{road:1+ids.length,indoor:0,virtual:0,unknown:0},legacyFiles:1,corosFiles:1+ids.length,paired:1,originalFilesRepresented:2+ids.length,legacyIdsPreserved:1},settingsAudit:{schema:'R8E-settings-audit-v1',settingsValuesValidated:true,valid:7,invalid:0,unknown:0,duplicates:0}}}
function stored(value=9){
 const n=new TextEncoder().encode('old.fit'),b=new Uint8Array([value,8,7]),l=30+n.length+b.length,c=46+n.length,o=new Uint8Array(l+c+22),v=new DataView(o.buffer),s16=(p,x)=>v.setUint16(p,x,true),s32=(p,x)=>v.setUint32(p,x,true),crc=crc32(b);
 s32(0,0x04034b50);s16(4,20);s32(14,crc);s32(18,b.length);s32(22,b.length);s16(26,n.length);o.set(n,30);o.set(b,30+n.length);
 s32(l,0x02014b50);s16(l+4,20);s16(l+6,20);s32(l+16,crc);s32(l+20,b.length);s32(l+24,b.length);s16(l+28,n.length);o.set(n,l+46);s32(l+c,0x06054b50);s16(l+c+8,1);s16(l+c+10,1);s32(l+c+12,c);s32(l+c+16,l);return o.buffer;
}








export async function runNewTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const m=manifest();m.activities[0].reviewKey=JSON.stringify([100,1000,1000,100,2,7,'road']);m.plan.additionalCoros=0;
 const name=PREFIX+crypto.randomUUID();let db,seed,files;const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 async function col(n){const f=files.slice(0,n),catalog=await buildCatalog(seed,f);return {files:f,catalog,head:{schema:'R9K-head-v1',base:[...sourceIdentity(seed)],catalog:[...catalog.source],count:n}}}
 try{
 await check('Base absente sans création durable',async()=>await reject(()=>openDB(name))&&!(await indexedDB.databases()).some(x=>x.name===name));
 await check('Annulation initiale : aucune archive écrite',async()=>{seed=await seal(new Blob(['json']),new Blob([stored()]),m);files=Array.from({length:12},(_,i)=>new Blob([qualifiedFixture({start:1165399200+i*3600})]));db=await openDB(name,{create:true});const c=await col(1);return await reject(()=>save(db,seed,c,{abortForTest:true}))&&(await read(db))===null});
 await check('Première génération avec originaux partagés',async()=>{await save(db,seed,await col(1));const r=await validate(await read(db));return r.meta.generations.length===1&&r.files.length===1});
 await check('Source inchangée : aucune nouvelle génération',async()=>{const r=await save(db,seed,await col(1));return !r.committed&&r.unchanged});
 await check('Deux écritures concurrentes : une seule nouvelle génération',async()=>{const c=await col(2),r=await Promise.allSettled([save(db,seed,c),save(db,seed,c)]);return r.filter(x=>x.status==='fulfilled'&&x.value.committed).length===1&&(await validate(await read(db))).meta.generations.length===2});
 await check('Annulation d’un ajout : deux générations préservées',async()=>{const c=await col(3);return await reject(()=>save(db,seed,c,{abortForTest:true}))&&(await validate(await read(db))).files.length===2});
 await check('Rotation sur douze générations : dix dernières conservées',async()=>{for(let i=3;i<=12;i++)await save(db,seed,await col(i));const r=await validate(await read(db));return r.files.length===12&&r.meta.generations.length===KEEP&&r.meta.generations[0].sequence===3&&r.meta.generations.at(-1).sequence===12});
 await check('Réouverture et récupération de la plus ancienne génération retenue',async()=>{db.close();db=await openDB(name);const r=await select(await read(db),3);return r.collection.files.length===3&&same(r.collection.head,(await col(3)).head)});
 await check('Génération expirée et retour en arrière refusés',async()=>{const c=await col(2);return await reject(async()=>select(await read(db),2))&&await reject(()=>save(db,seed,c))});
 await check('Altération d’un original ou d’un pointeur refusée',async()=>{const s=await read(db);return await reject(()=>validate({...s,files:[new Blob(['bad']),...s.files.slice(1)]}))&&await reject(()=>validate({...s,meta:{...s.meta,generations:s.meta.generations.map((g,i)=>i?g:{...g,catalog:[]})}}))});
 await check('Suppression réelle interdite',()=>reject(()=>dropFixture(DB_NAME)));
 }finally{db?.close();await dropFixture(name)}
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
