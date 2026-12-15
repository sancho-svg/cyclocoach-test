import {runTests as prior} from '../banc-r9n-backup/tests.mjs';
import {seal} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {makeBackup} from '../banc-r9n-backup/backup.mjs';
import {DB_NAME,PREFIX,openDB,read,decode,validate,recover,dropFixture} from './restore.mjs';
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
 const name=PREFIX+crypto.randomUUID();let db,seed,blob,other,expected;const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 async function pack(files){const catalog=await buildCatalog(seed,files),head={schema:'R9K-head-v1',base:[...sourceIdentity(seed)],catalog:[...catalog.source],count:files.length};return makeBackup(seed,{files,catalog,head})}
 try{
 await check('Récupération autonome décodée et vérifiée',async()=>{seed=await seal(new Blob(['json']),new Blob([stored()]),m);const f1=new Blob([qualifiedFixture()]),f2=new Blob([qualifiedFixture({start:1165402800})]);blob=await pack([f1,f2]);other=await pack([f1]);expected=await decode(blob);return (await validate(expected)).collection.files.length===2});
 await check('Base absente sans création durable',async()=>await reject(()=>openDB(name))&&!(await indexedDB.databases()).some(x=>x.name===name));
 await check('Annulation atomique de la récupération',async()=>{db=await openDB(name,{create:true});return await reject(()=>recover(db,blob,{abortForTest:true}))&&(await read(db))===null});
 await check('Sauvegarde tronquée refusée avant écriture',async()=>await reject(()=>recover(db,blob.slice(0,-1)))&&(await read(db))===null);
 await check('Deux récupérations concurrentes : une seule écriture',async()=>{const r=await Promise.allSettled([recover(db,blob),recover(db,blob)]);return r.filter(x=>x.status==='fulfilled'&&x.value.committed).length===1&&same((await read(db)).head,expected.head)});
 await check('Réouverture : tous les originaux décodés sont identiques',async()=>{db.close();db=await openDB(name);const r=await validate(await read(db));return same(r.collection.head,expected.head)&&same(sourceIdentity(r.seed),sourceIdentity(seed))});
 await check('Récupération répétée sans écrasement',async()=>{const r=await recover(db,blob);return r.alreadyRecovered&&!r.committed});
 await check('Récupération différente refusée et premier état conservé',async()=>await reject(()=>recover(db,other))&&same((await read(db)).head,expected.head));
 await check('Original FIT altéré après restauration refusé',()=>reject(()=>validate({...expected,files:[new Blob(['bad']),expected.files[1]]})));
 await check('Annulation de lecture et suppression réelle interdites',async()=>await reject(()=>validate(expected,{active:()=>false}))&&await reject(()=>dropFixture(DB_NAME)));
 }finally{db?.close();await dropFixture(name)}
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
