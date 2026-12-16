import {makeBackup,inspectBackup,mergeVerified,restoreFixture,publicSummary} from './backup.mjs';
import {emptyRegister,latestLedger,savePreview,openFixture,readFixture,writeFixture,dropFixture} from '../banc-r15f-generations-calendrier/store.mjs';
import {input,journal} from '../banc-r14m-reservation/fixtures.mjs';
function make(){
 const a=input(),cmd={mode:'simulation',input:a,expectedRevision:0,now:a.now},one=savePreview(emptyRegister({ledger:a.ledger}),cmd);
 const b=input();b.ledger=latestLedger(one);b.now+=1000;b.journal=journal([[0,{fatigue:'high'}]]);
 const two=savePreview(one,{mode:'simulation',input:b,expectedRevision:1,now:b.now});
 return {a,cmd,one,two};
}
export async function runTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const {one,two}=make(),backup=await makeBackup(two),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 await test('empreinte SHA et relecture exacte',async()=>backup.sha256.length===64&&same(await inspectBackup(backup),two));
 await test('octet modifié refusé',()=>reject(()=>inspectBackup({...backup,payload:backup.payload+' '})));
 await test('empreinte modifiée refusée',()=>reject(()=>inspectBackup({...backup,sha256:'0'.repeat(64)})));
 await test('annulation de lecture',()=>reject(()=>inspectBackup(backup,{active:()=>false})));
 await test('complément de générations seulement',()=>same(mergeVerified(one,two),two));
 await test('ancienne sauvegarde ne rétrograde jamais',()=>mergeVerified(two,one)===two);
 await test('même sauvegarde sans doublon',()=>mergeVerified(two,two)===two);
 await test('historique divergent refusé',()=>{const a=JSON.parse(JSON.stringify(two));a.generations[0].view.note='divergence';return reject(()=>mergeVerified(one,a))});
 await test('initialisation explicite indispensable',()=>reject(()=>mergeVerified(emptyRegister(),two)));
 await test('initialisation vierge autorisée, historique intact',()=>same(mergeVerified(emptyRegister(),two,{allowEmptyInitialization:true}),two));
 await test('diagnostic sans contenu privé ni prétendue authenticité',()=>{const s=publicSummary(two);return !s.sourceAuthenticityProven&&!JSON.stringify(s).includes('2026')&&!s.privatePayloadExported});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export async function runBrowserTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const {one,two,cmd,a}=make(),name='cyclocoach-r15f-fixture-restore',backup=await makeBackup(two);let db;
 await dropFixture(name);
 try{
  db=await openFixture(name);
  await test('base vierge restaurée explicitement',async()=>{const r=await restoreFixture(db,backup,{expectedRevision:0,allowEmptyInitialization:true});return r.revision===2});
  await test('ancienne sauvegarde ne remplace pas base',async()=>{const r=await restoreFixture(db,await makeBackup(one),{expectedRevision:2});return r.revision===2});
  await test('révision périmée refusée',()=>reject(()=>restoreFixture(db,backup,{expectedRevision:1})));
  db.close();await dropFixture(name);db=await openFixture(name);await writeFixture(db,cmd,{initializeLedger:a.ledger});
  await test('annulation en transaction laisse génération initiale',async()=>{let n=0;return await reject(()=>restoreFixture(db,backup,{expectedRevision:1,active:()=>++n<=4}))&&(await readFixture(db)).revision===1});
  await test('restauration complémentaire atomique',async()=>{const r=await restoreFixture(db,backup,{expectedRevision:1});db.close();db=await openFixture(name);return r.revision===2&&JSON.stringify(await readFixture(db))===JSON.stringify(two)});
 }finally{db?.close();await dropFixture(name)}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
