import {runTests as prior} from '../banc-r9j-collection/tests.mjs';
import {seal} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {DB_NAME,PREFIX,openDB,inspect,append,migrate,dropFixture} from './store.mjs';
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
 const name=PREFIX+crypto.randomUUID();let db,seed,files;
 await check('Lecture collection absente sans création durable',async()=>await reject(()=>openDB(name))&&!(await indexedDB.databases()).some(x=>x.name===name));
 await check('Migration annulée : aucun FIT écrit',async()=>{seed=await seal(new Blob(['json']),new Blob([stored()]),m);files=Array.from({length:65},(_,i)=>new Blob([qualifiedFixture({start:1165399200+i*3600})]));db=await openDB(name,{create:true});return await reject(()=>migrate(db,seed,[files[0]],{abortForTest:true}))&&(await inspect(db,seed)).files.length===0});
 await check('Migration du premier FIT indépendant',async()=>{const r=await migrate(db,seed,[files[0]]);return r.committed&&(await inspect(db,seed)).files.length===1});
 await check('Migration répétée sans écriture',async()=>{const r=await migrate(db,seed,[files[0]]);return r.alreadyMigrated&&!r.committed&&r.count===1});
 await check('Migration divergente refusée',()=>reject(()=>migrate(db,seed,[files[1]])));
 await check('Doublon FIT refusé',()=>reject(()=>append(db,seed,[files[0]])));
 await check('Deux écritures concurrentes : une seule acceptée',async()=>{const r=await Promise.allSettled([append(db,seed,[files[1]]),append(db,seed,[files[1]])]);return r.filter(x=>x.status==='fulfilled').length===1&&(await inspect(db,seed)).files.length===2});
 await check('Ajout groupé annulé : deux FIT préservés',async()=>await reject(()=>append(db,seed,files.slice(2),{abortForTest:true}))&&(await inspect(db,seed)).files.length===2);
 await check('65 FIT binaires indépendants persistants',async()=>{await append(db,seed,files.slice(2));db.close();db=await openDB(name);const r=await inspect(db,seed);return r.files.length===65&&r.catalog.manifest.activities.length===66&&r.catalog.source[1]===seed.zipHash});
 await check('Clé inconnue refusée',async()=>{await new Promise((ok,no)=>{const tx=db.transaction('fits','readwrite');tx.objectStore('fits').add('bad','unexpected');tx.oncomplete=ok;tx.onabort=no});return reject(()=>inspect(db,seed))});
 await check('Nettoyage exclusivement fictif',async()=>{db?.close();await dropFixture(name);return reject(()=>dropFixture(DB_NAME))});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
