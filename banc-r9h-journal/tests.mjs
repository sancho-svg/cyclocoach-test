import {runTests as prior} from '../banc-r9g-context/tests.mjs';
import {seal,hash} from '../banc-r8f2-stockage/storage.mjs';
import {appendStored} from '../banc-r9b2-fit/single.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {makeDelta,applyDelta,replay,FIXTURE_PREFIX,openFixture,appendFixture,readLedger,dropFixture} from './ledger.mjs';
const a='a'.repeat(64),b='b'.repeat(64);
function manifest(ids=[]){return {schema:'R8F-private-manifest-v1',activities:[{id:a,kind:'road',primary:{source:'cyclocoach',id:a},alternate:{source:'coros',id:b},proof:'records'},...ids.map(id=>({id,kind:'road',primary:{source:'coros',id},alternate:null,proof:'coros-only'}))],plan:{schema:'R8D-migration-plan-v1',planReviewable:true,reservations:0,overlappingEntries:0,unqualifiedIntervals:0,legacyOnly:0,plannedActivityEntries:1+ids.length,typeCounts:{road:1+ids.length,indoor:0,virtual:0,unknown:0},legacyFiles:1,corosFiles:1+ids.length,paired:1,originalFilesRepresented:2+ids.length,legacyIdsPreserved:1},settingsAudit:{schema:'R8E-settings-audit-v1',settingsValuesValidated:true,valid:7,invalid:0,unknown:0,duplicates:0}}}
function stored(value=9){
 const n=new TextEncoder().encode('old.fit'),b=new Uint8Array([value,8,7]),l=30+n.length+b.length,c=46+n.length,o=new Uint8Array(l+c+22),v=new DataView(o.buffer),s16=(p,x)=>v.setUint16(p,x,true),s32=(p,x)=>v.setUint32(p,x,true),crc=crc32(b);
 s32(0,0x04034b50);s16(4,20);s32(14,crc);s32(18,b.length);s32(22,b.length);s16(26,n.length);o.set(n,30);o.set(b,30+n.length);
 s32(l,0x02014b50);s16(l+4,20);s16(l+6,20);s32(l+16,crc);s32(l+20,b.length);s32(l+24,b.length);s16(l+28,n.length);o.set(n,l+46);s32(l+c,0x06054b50);s16(l+c+8,1);s16(l+c+10,1);s32(l+c+12,c);s32(l+c+16,l);return o.buffer;
}

export async function runNewTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=async f=>{try{await f();return false}catch{return true}};
 let seed,c1,c2,d1,d2,id1,id2;
 await check('Deux ajouts FIT successifs sans copie intégrale du ZIP dans les deltas',async()=>{
 seed=await seal(new Blob(['json']),new Blob([stored()]),manifest());
 const f1=new Uint8Array(qualifiedFixture({cad:91})),f2=new Uint8Array(qualifiedFixture({cad:92}));
 id1=await hash(f1.buffer);id2=await hash(f2.buffer);
 c1=await seal(seed.json,new Blob([appendStored(await seed.zip.arrayBuffer(),'r9-import/'+id1+'.fit',f1)]),manifest([id1]));
 c2=await seal(seed.json,new Blob([appendStored(await c1.zip.arrayBuffer(),'r9-import/'+id2+'.fit',f2)]),manifest([id1,id2]));
 d1=await makeDelta(seed,c1,1);d2=await makeDelta(c1,c2,2);
 return (await replay(seed,[d1,d2])).zipHash===c2.zipHash&&!('zip'in d1)&&!('json'in d2);
 });
 await check('Journal vide : source exacte',async()=>(await replay(seed,[])).indexHash===seed.indexHash);
 await check('Retour à la première génération par relecture du préfixe',async()=>(await replay(seed,[d1])).zipHash===c1.zipHash);
 await check('Delta déplacé ou manquant refusé',()=>reject(()=>replay(seed,[d2])));
 await check('Delta répété refusé',()=>reject(()=>replay(seed,[d1,d1])));
 await check('Parent altéré refusé',()=>reject(()=>replay(seed,[{...d1,parent:[]}])));
 await check('FIT altéré refusé',()=>reject(()=>replay(seed,[{...d1,fit:new Blob(['altered'])}])));
 await check('Empreinte attendue altérée refusée',()=>reject(()=>replay(seed,[{...d1,expected:[]}])));
 await check('Index altéré refusé',()=>reject(()=>replay(seed,[{...d1,index:d1.index+' '}]))); 
 await check('Annulation sans modification',()=>reject(()=>replay(seed,[d1],{active:()=>false})));
 await check('Base non fictive interdite',()=>reject(()=>openFixture('cyclocoach-r9h-real')));
 const name=FIXTURE_PREFIX+crypto.randomUUID();let db;
 await check('Transaction annulée : aucun delta',async()=>{db=await openFixture(name);return await reject(()=>appendFixture(db,seed,d1,{abortForTest:true}))&&(await readLedger(db,seed)).sequence===0});
 await check('Premier delta enregistré',async()=>{const r=await appendFixture(db,seed,d1);return r.committed&&(await readLedger(db,seed)).candidate.zipHash===c1.zipHash});
 await check('Deux écritures concurrentes : une seule acceptée',async()=>{const r=await Promise.allSettled([appendFixture(db,seed,d2),appendFixture(db,seed,d2)]);return r.filter(x=>x.status==='fulfilled').length===1&&(await readLedger(db,seed)).sequence===2});
 await check('Réouverture : deux générations et même empreinte',async()=>{db.close();db=await openFixture(name);const r=await readLedger(db,seed);return r.sequence===2&&r.candidate.zipHash===c2.zipHash});
 await check('Nettoyage exclusivement fictif',async()=>{db?.close();await dropFixture(name);return reject(()=>dropFixture('cyclocoach-r9h-real'))});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
