import {runTests as prior} from '../banc-r9f-generation/tests.mjs';
import {seal,hash} from '../banc-r8f2-stockage/storage.mjs';
import {makeGeneration,DB_NAME,dropFixture} from '../banc-r9f-generation/store.mjs';
import {appendStored} from '../banc-r9b2-fit/single.mjs';
import {crc32} from '../banc-r8b-sources/zip.mjs';
import {qualifiedFixture} from '../banc-r4p18/historique/a22v3--a09--qualified-fixtures.mjs';
import {auditAppend,openExistingGeneration} from './reader.mjs';
const a='a'.repeat(64),b='b'.repeat(64);
function manifest(id=null){return {schema:'R8F-private-manifest-v1',activities:[{id:a,kind:'road',primary:{source:'cyclocoach',id:a},alternate:{source:'coros',id:b},proof:'records'},...(id?[{id,kind:'road',primary:{source:'coros',id},alternate:null,proof:'coros-only'}]:[])],plan:{schema:'R8D-migration-plan-v1',planReviewable:true,reservations:0,overlappingEntries:0,unqualifiedIntervals:0,legacyOnly:0,plannedActivityEntries:id?2:1,typeCounts:{road:id?2:1,indoor:0,virtual:0,unknown:0},legacyFiles:1,corosFiles:id?2:1,paired:1,originalFilesRepresented:id?3:2,legacyIdsPreserved:1},settingsAudit:{schema:'R8E-settings-audit-v1',settingsValuesValidated:true,valid:7,invalid:0,unknown:0,duplicates:0}}}
function stored(value=9){
 const n=new TextEncoder().encode('old.fit'),b=new Uint8Array([value,8,7]),l=30+n.length+b.length,c=46+n.length,o=new Uint8Array(l+c+22),v=new DataView(o.buffer),s16=(p,x)=>v.setUint16(p,x,true),s32=(p,x)=>v.setUint32(p,x,true),crc=crc32(b);
 s32(0,0x04034b50);s16(4,20);s32(14,crc);s32(18,b.length);s32(22,b.length);s16(26,n.length);o.set(n,30);o.set(b,30+n.length);
 s32(l,0x02014b50);s16(l+4,20);s16(l+6,20);s32(l+16,crc);s32(l+20,b.length);s32(l+24,b.length);s16(l+28,n.length);o.set(n,l+46);s32(l+c,0x06054b50);s16(l+c+8,1);s16(l+c+10,1);s32(l+c+12,c);s32(l+c+16,l);return o.buffer;
}
export async function runNewTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=async(f,part)=>{try{await f();return false}catch(e){return !part||String(e).includes(part)}};
 let base,g,id,fit,entry;
 await check('Ajout FIT binaire vérifié octet par octet et doublon refusé',async()=>{fit=new Uint8Array(qualifiedFixture());id=await hash(fit.buffer);entry='r9-import/'+id+'.fit';base=await seal(new Blob(['json']),new Blob([stored()]),manifest());g=await makeGeneration(base,await seal(base.json,new Blob([appendStored(stored(),entry,fit)]),manifest(id)));const r=await auditAppend(base,g);return r.after===2&&r.exactZipAppendVerified&&r.duplicateRefused;});
 await check('Ancienne entrée ZIP modifiée malgré nouveau scellement : refus',async()=>{const bad=await makeGeneration(base,await seal(base.json,new Blob([appendStored(stored(5),entry,fit)]),manifest(id)));return reject(()=>auditAppend(base,bad),'ajout strict')});
 await check('FIT ajouté différent de son empreinte : refus',async()=>{const bad=await makeGeneration(base,await seal(base.json,new Blob([appendStored(stored(),entry,new Uint8Array(qualifiedFixture({cad:91})))]),manifest(id)));return reject(()=>auditAppend(base,bad),'FIT ajouté divergent')});
 await check('Génération absente : pas de retour implicite à la source initiale',()=>reject(()=>auditAppend(base,null),'absente'));
 await check('Source initiale différente : refus',()=>reject(()=>auditAppend(base,{...g,baseSource:[]}),'Source initiale'));
 await check('Annulation avant lecture',()=>reject(()=>auditAppend(null,null,{active:()=>false}),'Interruption'));
 await check('Diagnostic append sans empreintes et sans autorisation',async()=>{const r=await auditAppend(base,g);return !JSON.stringify(r).includes(id)&&!('candidate'in r)&&!r.activationAuthorized&&!r.activeApplicationModified});
 await check('Lecture base absente sans création durable',async()=>{const n=DB_NAME+'-fixture-'+crypto.randomUUID();try{if(!await reject(()=>openExistingGeneration(n),'absente'))return false;return !(await indexedDB.databases()).some(x=>x.name===n)}finally{await dropFixture(n)}});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
