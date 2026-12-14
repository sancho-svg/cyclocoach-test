import {hash,eligible,validateManifest,seal,verify,openDB,addCandidate,readCandidate,dropFixture,DB_NAME} from './storage.mjs';
import {runTests as prior} from '../banc-r8e-parametres/tests.mjs';
const a='a'.repeat(64),b='b'.repeat(64);
const fixture=()=>({schema:'R8F-private-manifest-v1',activities:[{id:a,kind:'road',primary:{source:'cyclocoach',id:a},alternate:{source:'coros',id:b},proof:'records'}],plan:{schema:'R8D-migration-plan-v1',planReviewable:true,reservations:0,overlappingEntries:0,unqualifiedIntervals:0,legacyOnly:0,plannedActivityEntries:1,typeCounts:{road:1,indoor:0,virtual:0,unknown:0},legacyFiles:1,corosFiles:1,paired:1,originalFilesRepresented:2,legacyIdsPreserved:1},settingsAudit:{schema:'R8E-settings-audit-v1',settingsValuesValidated:true,valid:7,invalid:0,unknown:0,duplicates:0}});
export function runPureTests(){const checks=[],check=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=f=>{try{f();return false}catch{return true}};
 check('Plan admissible seulement sans réserve',()=>{let m=fixture();return eligible(m.plan,m.settingsAudit)&&!eligible({...m.plan,overlappingEntries:1},m.settingsAudit)});
 check('Paramètres invalides interdisent le stockage',()=>{let m=fixture();return !eligible(m.plan,{...m.settingsAudit,settingsValuesValidated:false})});
 check('Index conserve les deux sources et identifiant historique',()=>validateManifest(fixture())===true);
 check('Index incomplet refusé',()=>{let m=fixture();m.activities[0].alternate=null;return reject(()=>validateManifest(m))});
 check('Identifiant substitué refusé',()=>{let m=fixture();m.activities[0].id=b;return reject(()=>validateManifest(m))});
 check('Collision dans le catalogue refusée',()=>{let m=fixture();m.activities.push(m.activities[0]);m.plan.plannedActivityEntries=2;return reject(()=>validateManifest(m))});
 return checks;
}
export async function runNativeTests(){
 const checks=[],check=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e)})}},reject=async f=>{try{await f();return false}catch{return true}};
 let bundle;await check('Scellement des archives et index fictifs',async()=>{bundle=await seal(new Blob(['archive-json']),new Blob(['archive-zip']),fixture());return (await verify(bundle)).indexVerified});
 await check('Altération archive détectée après relecture',()=>reject(()=>verify({...bundle,json:new Blob(['altered'])})));
 await check('Altération index détectée',()=>reject(()=>verify({...bundle,index:bundle.index+' '})));
 await check('Altération ZIP détectée',()=>reject(()=>verify({...bundle,zip:new Blob(['altered-zip'])})));
 await check('Ordre des propriétés modifié : texte exact différent',()=>{const m=JSON.parse(bundle.index);return reject(()=>verify({...bundle,index:JSON.stringify(Object.fromEntries(Object.entries(m).reverse()))}));});
 await check('Index invalide même avec empreinte recalculée',async()=>{const m=JSON.parse(bundle.index);m.activities[0].alternate=null;const index=JSON.stringify(m),indexHash=await hash(new TextEncoder().encode(index));return reject(()=>verify({...bundle,index,indexHash}));});
 const name=DB_NAME+'-fixture-'+crypto.randomUUID();let db;
 await check('Ouverture IndexedDB isolée',async()=>{db=await openDB(name);return (await readCandidate(db))===null});
 await check('Transaction annulée : aucune donnée enregistrée',async()=>{if(!db||!bundle)return false;return await reject(()=>addCandidate(db,bundle,{abortForTest:true}))&&(await readCandidate(db))===null});
 await check('Transaction complète et relecture après réouverture',async()=>{if(!db||!bundle)return false;await addCandidate(db,bundle);db.close();db=await openDB(name);const r=await verify(await readCandidate(db));return r.archivesVerified===2&&r.indexVerified});
 await check('Deuxième import refusé sans écraser le premier',async()=>{if(!db||!bundle)return false;return await reject(()=>addCandidate(db,{...bundle,index:'different'}))&&(await readCandidate(db)).index===bundle.index});
 await check('Diagnostic sans données privées',async()=>{if(!db)return false;const r=await verify(await readCandidate(db)),s=JSON.stringify(r);return !s.includes(a)&&!s.includes(b)&&!s.includes('archive-json')});
 await check('Nettoyage de la base fictive uniquement',async()=>{if(db)db.close();await dropFixture(name);return true});
 return checks;
}
export async function runTests(){const checks=[...(await prior()).checks,...runPureTests(),...await runNativeTests()];return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};}
