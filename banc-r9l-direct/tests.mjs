import {runTests as prior} from '../banc-r9k-storage/tests.mjs';
import {seal} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {PREFIX,openDB,inspect,append,dropFixture} from '../banc-r9k-storage/store.mjs';
import {requireCollection,previewFIT,checkedContext} from './reader.mjs';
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
 const name=PREFIX+crypto.randomUUID();let db,seed,f1,f2,s;
 await check('Collection vide refusée sans retour à historique ancien',async()=>{seed=await seal(new Blob(['json']),new Blob([stored()]),m);db=await openDB(name,{create:true});const empty=await inspect(db,seed);return reject(()=>requireCollection(seed,empty))});
 await check('Source directe avec premier FIT déjà stocké',async()=>{f1=new Blob([qualifiedFixture()]);f2=new Blob([qualifiedFixture({start:1165402800})]);await append(db,seed,[f1]);s=requireCollection(seed,await inspect(db,seed));return s.files.length===1});
 await check('Source initiale ou pointeur divergent refusé',()=>reject(()=>requireCollection(seed,{...s,head:{...s.head,base:[]}})));
 await check('FIT déjà représenté : aucun ajout ni écriture',async()=>{const r=await previewFIT(seed,s,f1);return r.status==='already-represented'&&r.before===2&&r.after===2&&!r.persisted});
 await check('FIT distinct : prévisualisation 2 vers 3 sans écriture',async()=>{const r=await previewFIT(seed,s,f2);return r.status==='candidate'&&r.after===3&&r.added===1&&!r.persisted&&(await inspect(db,seed)).files.length===1});
 await check('FIT superposé différent : refus',()=>reject(()=>previewFIT(seed,s,new Blob([qualifiedFixture({cad:91})]))));
 await check('Annulation et calcul hors source refusés',async()=>await reject(()=>previewFIT(seed,s,f2,{active:()=>false}))&&await reject(()=>checkedContext({catalogSource:[],read:{primary:2}},s,'2026-12-15')));
 await check('Réouverture : collection et empreinte inchangées',async()=>{db.close();db=await openDB(name);const t=await inspect(db,seed);return JSON.stringify(t.head)===JSON.stringify(s.head)&&t.files.length===1});
 db?.close();await dropFixture(name);
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
