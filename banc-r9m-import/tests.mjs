import {runTests as prior} from '../banc-r9l-direct/tests.mjs';
import {seal} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {PREFIX,openDB,inspect,append,dropFixture} from '../banc-r9k-storage/store.mjs';
import {prepare,verifyTicket,commit} from './import.mjs';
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
 const name=PREFIX+crypto.randomUUID();let db,seed,f1,f2,f3,s,t,t3;
 try{
 await check('Source isolée et prévisualisation exacte sans écriture',async()=>{seed=await seal(new Blob(['json']),new Blob([stored()]),m);db=await openDB(name,{create:true});f1=new Blob([qualifiedFixture()]);f2=new Blob([qualifiedFixture({start:1165402800})]);f3=new Blob([qualifiedFixture({start:1165406400})]);await append(db,seed,[f1]);s=await inspect(db,seed);const r=await prepare(seed,s,f2);t=r.ticket;t3=(await prepare(seed,s,f3)).ticket;return r.report.after===3&&t.expected.count===2&&(await inspect(db,seed)).files.length===1});
 await check('Doublon : aucun ticket d’écriture',async()=>{const r=await prepare(seed,s,f1);return r.ticket===null&&r.report.added===0});
 await check('Ticket altéré refusé',()=>reject(()=>verifyTicket(seed,s,{...t,id:'bad'})));
 await check('FIT substitué après prévisualisation refusé',()=>reject(()=>verifyTicket(seed,s,{...t,file:f3})));
 await check('Annulation transactionnelle : aucun nouveau FIT',async()=>await reject(()=>commit(db,seed,t,{abortForTest:true}))&&(await inspect(db,seed)).files.length===1);
 await check('Deux tickets concurrents : une seule écriture',async()=>{const r=await Promise.allSettled([commit(db,seed,t),commit(db,seed,t)]);return r.filter(x=>x.status==='fulfilled').length===1&&(await inspect(db,seed)).files.length===2});
 await check('Autre ticket périmé refusé même si FIT différent',()=>reject(()=>commit(db,seed,t3)));
 await check('Réouverture : première écriture exacte',async()=>{db.close();db=await openDB(name);const r=await inspect(db,seed);return JSON.stringify(r.head)===JSON.stringify(t.expected)});
 await check('Nouveau ticket actualisé : deuxième ajout accepté',async()=>{const r=await prepare(seed,await inspect(db,seed),f3);await commit(db,seed,r.ticket);return (await inspect(db,seed)).files.length===3});
 await check('Ancien ticket ne peut pas écraser les nouveaux FIT',async()=>await reject(()=>commit(db,seed,t))&&(await inspect(db,seed)).files.length===3);
 }finally{db?.close();await dropFixture(name)}
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
