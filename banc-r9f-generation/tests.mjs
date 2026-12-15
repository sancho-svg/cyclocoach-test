import {seal} from '../banc-r8f2-stockage/storage.mjs';
import {runTests as prior} from '../banc-r9d-coach/tests.mjs';
import {DB_NAME,makeGeneration,validateGeneration,openDB,read,saveGeneration,reopen,dropFixture} from './store.mjs';
const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64);
function manifest(newOne=false){return {schema:'R8F-private-manifest-v1',activities:[{id:a,kind:'road',primary:{source:'cyclocoach',id:a},alternate:{source:'coros',id:b},proof:'records'},...(newOne?[{id:c,kind:'road',primary:{source:'coros',id:c},alternate:null,proof:'coros-only'}]:[])],plan:{schema:'R8D-migration-plan-v1',planReviewable:true,reservations:0,overlappingEntries:0,unqualifiedIntervals:0,legacyOnly:0,plannedActivityEntries:newOne?2:1,typeCounts:{road:newOne?2:1,indoor:0,virtual:0,unknown:0},legacyFiles:1,corosFiles:newOne?2:1,paired:1,originalFilesRepresented:newOne?3:2,legacyIdsPreserved:1},settingsAudit:{schema:'R8E-settings-audit-v1',settingsValuesValidated:true,valid:7,invalid:0,unknown:0,duplicates:0}}}
export async function runNewTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=async f=>{try{await f();return false}catch{return true}};
 let base,candidate,g;const name=DB_NAME+'-fixture-'+crypto.randomUUID();
 await check('Génération scellée, une seule nouvelle activité',async()=>{base=await seal(new Blob(['json']),new Blob(['zip']),manifest());candidate=await seal(base.json,new Blob(['zip2']),manifest(true));g=await makeGeneration(base,candidate);return g.summary.before===1&&g.summary.after===2;});
 await check('Aucun ajout refusé',()=>reject(()=>makeGeneration(base,base)));
 await check('Source initiale différente refusée',()=>reject(()=>validateGeneration(base,{...g,baseSource:[]})));
 await check('Candidat altéré refusé',()=>reject(()=>validateGeneration(base,{...g,candidate:{...candidate,zip:new Blob(['altered'])}})));
 await check('Comptages falsifiés refusés',()=>reject(()=>validateGeneration(base,{...g,summary:{...g.summary,added:2}})));
 await check('Annulation transactionnelle sans génération',async()=>{await reject(()=>saveGeneration(base,g,{name,abortForTest:true}));return (await reopen(name))===null});
 await check('Persistance vérifiée après fermeture',async()=>{const r=await saveGeneration(base,g,{name});return r.persisted&&r.reopened&&r.verified&&r.after===2&&!r.activeApplicationModified});
 await check('Deuxième écriture refusée sans écrasement',async()=>await reject(()=>saveGeneration(base,g,{name}))&&(await reopen(name)).candidate.indexHash===candidate.indexHash);
 await check('Diagnostic sans empreinte ni contenu privé',async()=>{const r=await validateGeneration(base,await reopen(name)),s=JSON.stringify(r);return !s.includes(a)&&!s.includes('baseSource')&&!s.includes('candidate')&&!r.activationAuthorized;});
 await check('Nettoyage limité à la base fictive',async()=>{await dropFixture(name);return await reject(()=>dropFixture(DB_NAME))});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...await runNewTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length}}
