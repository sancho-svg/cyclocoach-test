import {runTests as prior} from '../banc-r9i-journal/tests.mjs';
import {catalogManifest,buildCatalog} from './collection.mjs';
import {equalContexts} from './bridge.mjs';
import {seal,hash} from '../banc-r8f2-stockage/storage.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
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
 const row=(i,start=200+i*2000)=>({id:i.toString(16).padStart(64,'0'),kind:'road',reviewKey:JSON.stringify([start,1000,1000,100,2,7,'road'])});
 await check('65 FIT indépendants sans limite de 32 ni ZIP cumulé',()=>{const r=catalogManifest(m,Array.from({length:65},(_,i)=>row(i)));return r.activities.length===66&&r.plan.corosFiles===66&&r.plan.originalFilesRepresented===67&&m.activities.length===1});
 await check('Doublon de source primaire refusé',()=>reject(()=>catalogManifest(m,[{...row(1),id:a}])));
 await check('Doublon de source alternative refusé',()=>reject(()=>catalogManifest(m,[{...row(1),id:b}])));
 await check('Doublon entre ajouts refusé',()=>reject(()=>catalogManifest(m,[row(1),row(1)])));
 await check('Superposition ancienne refusée',()=>reject(()=>catalogManifest(m,[row(1,100)])));
 await check('Superposition entre ajouts refusée',()=>reject(()=>catalogManifest(m,[row(1,200),row(2,200)])));
 await check('Intervalle absent refusé',()=>reject(()=>catalogManifest(m,[{...row(1),reviewKey:null}])));
 await check('Type inconnu refusé',()=>reject(()=>catalogManifest(m,[{...row(1),kind:'unknown'}])));
 await check('Catalogue de FIT binaires réellement décrits',async()=>{const seed=await seal(new Blob(['json']),new Blob([stored()]),m);const f=new Blob([qualifiedFixture()]);const r=await buildCatalog(seed,[f]);return r.rows.length===1&&r.rows[0].id===await hash(await f.arrayBuffer())&&r.manifest.activities.length===2&&r.source[1]===seed.zipHash});
 await check('FIT binaire altéré refusé',async()=>{const seed=await seal(new Blob(['json']),new Blob([stored()]),m);return reject(()=>buildCatalog(seed,[new Blob([new Uint8Array(100)])]))});
 await check('Annulation avant accès aux sources',()=>reject(()=>buildCatalog(null,[],{active:()=>false})));
 await check('Comparaison de contexte : différence réelle refusée',()=>{const a={anchor:'a',asOf:'b',ageDays:1,periods:{x:1},evidence:{},permissions:{prescription:false},readOnly:true};return equalContexts(a,{...a})&&!equalContexts(a,{...a,periods:{x:2}})&&!equalContexts(a,{...a,permissions:{prescription:true}})});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
