import {runTests as prior} from '../banc-r9h-journal/tests.mjs';
import {seal,hash} from '../banc-r8f2-stockage/storage.mjs';
import {appendStored} from '../banc-r9b2-fit/single.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {makeGeneration} from '../banc-r9f-generation/store.mjs';
import {makeDelta} from '../banc-r9h-journal/ledger.mjs';
import {DB_NAME,FIXTURE_PREFIX,openJournal,inspectJournal,appendJournal,migrateFirst,dropFixture} from './store.mjs';
const a='a'.repeat(64),b='b'.repeat(64);
function manifest(ids=[]){return {schema:'R8F-private-manifest-v1',activities:[{id:a,kind:'road',primary:{source:'cyclocoach',id:a},alternate:{source:'coros',id:b},proof:'records'},...ids.map(id=>({id,kind:'road',primary:{source:'coros',id},alternate:null,proof:'coros-only'}))],plan:{schema:'R8D-migration-plan-v1',planReviewable:true,reservations:0,overlappingEntries:0,unqualifiedIntervals:0,legacyOnly:0,plannedActivityEntries:1+ids.length,typeCounts:{road:1+ids.length,indoor:0,virtual:0,unknown:0},legacyFiles:1,corosFiles:1+ids.length,paired:1,originalFilesRepresented:2+ids.length,legacyIdsPreserved:1},settingsAudit:{schema:'R8E-settings-audit-v1',settingsValuesValidated:true,valid:7,invalid:0,unknown:0,duplicates:0}}}
function stored(value=9){
 const n=new TextEncoder().encode('old.fit'),b=new Uint8Array([value,8,7]),l=30+n.length+b.length,c=46+n.length,o=new Uint8Array(l+c+22),v=new DataView(o.buffer),s16=(p,x)=>v.setUint16(p,x,true),s32=(p,x)=>v.setUint32(p,x,true),crc=crc32(b);
 s32(0,0x04034b50);s16(4,20);s32(14,crc);s32(18,b.length);s32(22,b.length);s16(26,n.length);o.set(n,30);o.set(b,30+n.length);
 s32(l,0x02014b50);s16(l+4,20);s16(l+6,20);s32(l+16,crc);s32(l+20,b.length);s32(l+24,b.length);s16(l+28,n.length);o.set(n,l+46);s32(l+c,0x06054b50);s16(l+c+8,1);s16(l+c+10,1);s32(l+c+12,c);s32(l+c+16,l);return o.buffer;
}


export async function runNewTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=async f=>{try{await f();return false}catch{return true}};
 let seed,c1,c2,g,d2,db;const name=FIXTURE_PREFIX+crypto.randomUUID();
 await check('Journal absent : aucune création durable',async()=>await reject(()=>openJournal(name))&&!(await indexedDB.databases()).some(x=>x.name===name));
 await check('Migration annulée : aucun ajout',async()=>{
 seed=await seal(new Blob(['json']),new Blob([stored()]),manifest());
 const f1=new Uint8Array(qualifiedFixture({cad:91})),f2=new Uint8Array(qualifiedFixture({cad:92})),id1=await hash(f1.buffer),id2=await hash(f2.buffer);
 c1=await seal(seed.json,new Blob([appendStored(await seed.zip.arrayBuffer(),'r9-import/'+id1+'.fit',f1)]),manifest([id1]));
 c2=await seal(seed.json,new Blob([appendStored(await c1.zip.arrayBuffer(),'r9-import/'+id2+'.fit',f2)]),manifest([id1,id2]));
 g=await makeGeneration(seed,c1);d2=await makeDelta(c1,c2,2);
 db=await openJournal(name,{create:true});
 return await reject(()=>migrateFirst(db,seed,g,{abortForTest:true}))&&(await inspectJournal(db,seed)).sequence===0});
 await check('Migration initiale exacte',async()=>{const r=await migrateFirst(db,seed,g);return r.committed&&(await inspectJournal(db,seed)).candidate.zipHash===c1.zipHash});
 await check('Migration répétée sans doublon',async()=>{const r=await migrateFirst(db,seed,g);return r.alreadyMigrated&&!r.committed&&r.sequence===1});
 await check('Migration divergente refusée',()=>reject(()=>migrateFirst(db,seed,{...g,baseSource:[]})));
 await check('Deuxième ajout et concurrence : un seul accepté',async()=>{const r=await Promise.allSettled([appendJournal(db,seed,d2),appendJournal(db,seed,d2)]);return r.filter(x=>x.status==='fulfilled').length===1&&(await inspectJournal(db,seed)).candidate.zipHash===c2.zipHash});
 await check('Réouverture et migration idempotente après deux ajouts',async()=>{db.close();db=await openJournal(name);const r=await migrateFirst(db,seed,g);return r.alreadyMigrated&&r.sequence===2&&(await inspectJournal(db,seed)).candidate.zipHash===c2.zipHash});
 await check('Clé inconnue détectée sans réparation silencieuse',async()=>{await new Promise((ok,no)=>{const tx=db.transaction('journal','readwrite');tx.objectStore('journal').add('bad','unexpected');tx.oncomplete=ok;tx.onabort=no});return reject(()=>inspectJournal(db,seed))});
 await check('Suppression réelle interdite et nettoyage fictif',async()=>{db?.close();await dropFixture(name);return reject(()=>dropFixture(DB_NAME))});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
