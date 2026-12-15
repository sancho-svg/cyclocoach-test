import {runTests as prior} from '../banc-r9p-generations/tests.mjs';
import {seal} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {PREFIX as LP,openDB as openLive,inspect,append,dropFixture as dropLive} from '../banc-r9k-storage/store.mjs';
import {prepare,commit} from '../banc-r9m-import/import.mjs';
import {PREFIX as BP,openDB as openBackup,read,validate,save,dropFixture as dropBackup} from '../banc-r9p-generations/generations.mjs';
import {reconcile,afterImport,publicStatus} from './sync.mjs';
const a='a'.repeat(64),b='b'.repeat(64);
function manifest(ids=[]){return {schema:'R8F-private-manifest-v1',activities:[{id:a,kind:'road',primary:{source:'cyclocoach',id:a},alternate:{source:'coros',id:b},proof:'records'},...ids.map(id=>({id,kind:'road',primary:{source:'coros',id},alternate:null,proof:'coros-only'}))],plan:{schema:'R8D-migration-plan-v1',planReviewable:true,reservations:0,overlappingEntries:0,unqualifiedIntervals:0,legacyOnly:0,plannedActivityEntries:1+ids.length,typeCounts:{road:1+ids.length,indoor:0,virtual:0,unknown:0},legacyFiles:1,corosFiles:1+ids.length,paired:1,originalFilesRepresented:2+ids.length,legacyIdsPreserved:1},settingsAudit:{schema:'R8E-settings-audit-v1',settingsValuesValidated:true,valid:7,invalid:0,unknown:0,duplicates:0}}}
function stored(value=9){
 const n=new TextEncoder().encode('old.fit'),b=new Uint8Array([value,8,7]),l=30+n.length+b.length,c=46+n.length,o=new Uint8Array(l+c+22),v=new DataView(o.buffer),s16=(p,x)=>v.setUint16(p,x,true),s32=(p,x)=>v.setUint32(p,x,true),crc=crc32(b);
 s32(0,0x04034b50);s16(4,20);s32(14,crc);s32(18,b.length);s32(22,b.length);s16(26,n.length);o.set(n,30);o.set(b,30+n.length);
 s32(l,0x02014b50);s16(l+4,20);s16(l+6,20);s32(l+16,crc);s32(l+20,b.length);s32(l+24,b.length);s16(l+28,n.length);o.set(n,l+46);s32(l+c,0x06054b50);s16(l+c+8,1);s16(l+c+10,1);s32(l+c+12,c);s32(l+c+16,l);return o.buffer;
}









export async function runNewTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const good=()=>({report:{verified:true,currentSourcesMatch:true,reopened:true,activities:3,generations:2,retention:10}});
 await check('Aucune sauvegarde si import non validé',async()=>{let calls=0;const r=await afterImport(async()=>({report:{committed:false}}),async()=>{calls++});return calls===0&&r.backup===null});
 await check('Import refusé : aucun déclenchement',async()=>{let calls=0;try{await afterImport(async()=>{throw Error('refus')},async()=>{calls++});return false}catch{return calls===0}});
 await check('Interruption avant sauvegarde : état à vérifier sans écriture',async()=>{let calls=0;const r=await reconcile({active:()=>false,save:async()=>{calls++},review:good});return calls===0&&!r.attempted&&r.status==='pending-verification'});
 await check('Écriture achevée mais relecture interrompue : pas de faux retour arrière',async()=>{let active=true;const r=await reconcile({active:()=>active,save:async()=>{active=false;return {committed:true}},review:good});return r.writeReported&&r.status==='pending-verification'});
 await check('Échec de sauvegarde après import : import toujours déclaré enregistré',async()=>{const r=await afterImport(async()=>({report:{committed:true}}),async()=>{throw Error('quota')});return r.imported.report.committed&&r.backup.status==='pending-verification'});
 await check('Relecture divergente non présentée comme sauvegarde validée',async()=>{const r=await reconcile({save:async()=>({unchanged:true}),review:async()=>({report:{verified:true,reopened:true,currentSourcesMatch:false}})});return !publicStatus(r,'startup').verified});
 const m=manifest();m.activities[0].reviewKey=JSON.stringify([100,1000,1000,100,2,7,'road']);m.plan.additionalCoros=0;
 const ln=LP+crypto.randomUUID(),bn=BP+crypto.randomUUID();let ld,bd,seed,f1,f2,f3;
 async function review(){const s=await validate(await read(bd)),live=await inspect(ld,seed);return {report:{verified:true,currentSourcesMatch:same(s.meta.generations.at(-1).catalog,live.head.catalog),reopened:true,activities:live.catalog.manifest.activities.length,generations:s.meta.generations.length,retention:10}}}
 async function sync(abortForTest=false){return reconcile({save:async()=>save(bd,seed,await inspect(ld,seed),{abortForTest}),review});}
 async function add(f){const r=await prepare(seed,await inspect(ld,seed),f);return {report:await commit(ld,seed,r.ticket)}}
 try{
 await check('Initialisation locale et rapprochement automatique',async()=>{seed=await seal(new Blob(['json']),new Blob([stored()]),m);f1=new Blob([qualifiedFixture()]);f2=new Blob([qualifiedFixture({start:1165402800})]);f3=new Blob([qualifiedFixture({start:1165406400})]);ld=await openLive(ln,{create:true});bd=await openBackup(bn,{create:true});await append(ld,seed,[f1]);const r=await sync();return r.status==='verified'&&r.newGeneration});
 await check('Import fictif suivi automatiquement de la deuxième génération',async()=>{const r=await afterImport(()=>add(f2),()=>sync());return r.imported.report.committed&&r.backup.status==='verified'&&r.backup.review.report.generations===2});
 await check('Sauvegarde annulée : troisième FIT conservé, deuxième sauvegarde intacte',async()=>{const r=await afterImport(()=>add(f3),()=>sync(true));return r.imported.report.committed&&r.backup.status==='pending-verification'&&(await inspect(ld,seed)).files.length===3&&(await validate(await read(bd))).files.length===2});
 await check('Réouverture : rattrapage sans réimporter le FIT',async()=>{ld.close();bd.close();ld=await openLive(ln);bd=await openBackup(bn);const r=await sync();return r.status==='verified'&&r.newGeneration&&(await validate(await read(bd))).files.length===3&&(await inspect(ld,seed)).files.length===3});
 await check('Nouvelle ouverture : aucune génération identique supplémentaire',async()=>{const r=await sync();return r.status==='verified'&&!r.newGeneration&&r.review.report.generations===3});
 await check('Diagnostic sans originaux ni empreintes',async()=>{const r=publicStatus(await sync(),'startup'),s=JSON.stringify(r);return r.verified&&!r.requiresReimport&&!s.includes('catalog')&&!s.includes('seed')&&!s.includes(a)});
 }finally{ld?.close();bd?.close();await dropLive(ln);await dropBackup(bn)}
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
