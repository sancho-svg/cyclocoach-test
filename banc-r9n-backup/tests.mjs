import {runTests as prior} from '../banc-r9m-import/tests.mjs';
import {seal} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {buildCatalog} from '../banc-r9j-collection/collection.mjs';
import {sourceIdentity} from '../banc-r9a-contexte/context.mjs';
import {makeBackup,readBackup} from './backup.mjs';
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
 let seed,s,blob;const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 await check('Sauvegarde autonome avec deux FIT binaires',async()=>{seed=await seal(new Blob(['json']),new Blob([stored()]),m);const files=[new Blob([qualifiedFixture()]),new Blob([qualifiedFixture({start:1165402800})])],catalog=await buildCatalog(seed,files);s={files,catalog,head:{schema:'R9K-head-v1',base:[...sourceIdentity(seed)],catalog:[...catalog.source],count:files.length}};blob=await makeBackup(seed,s);const r=await readBackup(blob);return same(sourceIdentity(seed),sourceIdentity(r.seed))&&same(r.collection.head,s.head)&&r.collection.files.length===2});
 await check('Format inconnu refusé',()=>reject(()=>readBackup(new Blob(['bad magic!!!',blob.slice(12)]))));
 await check('Sauvegarde tronquée refusée',()=>reject(()=>readBackup(blob.slice(0,-1))));
 await check('Octets supplémentaires refusés',()=>reject(()=>readBackup(new Blob([blob,'extra']))));
 await check('FIT altéré refusé',async()=>{const last=new Uint8Array(await blob.slice(-1).arrayBuffer());last[0]^=1;return reject(()=>readBackup(new Blob([blob.slice(0,-1),last])))});
 await check('Archive JSON altérée refusée',async()=>{const p=await blob.slice(0,12).arrayBuffer(),off=12+new DataView(p).getUint32(8,true);return reject(()=>readBackup(new Blob([blob.slice(0,off),'X',blob.slice(off+1)])))});
 await check('Pointeur falsifié refusé',()=>reject(()=>makeBackup(seed,{...s,head:{...s.head,count:9}})));
 await check('Annulation avant lecture ou création',async()=>await reject(()=>readBackup(blob,{active:()=>false}))&&await reject(()=>makeBackup(seed,s,{active:()=>false})));
 await check('Reconstruction de 65 FIT indépendants sans ZIP cumulé',async()=>{const files=Array.from({length:65},(_,i)=>new Blob([qualifiedFixture({start:1165399200+i*3600})])),catalog=await buildCatalog(seed,files),head={schema:'R9K-head-v1',base:[...sourceIdentity(seed)],catalog:[...catalog.source],count:files.length};const r=await readBackup(await makeBackup(seed,{files,catalog,head}));return r.collection.files.length===65&&same(r.collection.head,head)});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
