import {emptyRegister,validateRegister,latestLedger,savePreview,publicSummary,openFixture,readFixture,writeFixture,dropFixture} from './store.mjs';
import {input,journal} from '../banc-r14m-reservation/fixtures.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const make=()=>{const a=input();return {register:emptyRegister({ledger:a.ledger}),cmd:{mode:'simulation',input:a,expectedRevision:0,now:a.now}}};
 const first=()=>{const {register,cmd}=make();return savePreview(register,cmd)},reject=f=>{try{f();return false}catch{return true}};
 function next(r){const a=input();a.now+=1000;a.ledger=latestLedger(r);a.journal=journal([[0,{fatigue:'high'}]]);return {mode:'simulation',input:a,expectedRevision:r.revision,now:a.now}}
 test('une génération associe calendrier et rendez-vous',()=>{const r=first();return r.revision===1&&r.generations[0].view.rows.length===14&&r.generations[0].ledger.months.length===1});
 test('révision périmée refusée',()=>{const a=make();return reject(()=>savePreview(first(),a.cmd))});
 test('recalcul identique ne crée pas doublon',()=>{const r=first(),a=input();a.ledger=latestLedger(r);return savePreview(r,{mode:'simulation',input:a,now:a.now,expectedRevision:1})===r});
 test('nouvelle fatigue modifie aperçu, jamais ancien',()=>{const r=first(),b=JSON.stringify(r),n=savePreview(r,next(r));return n.revision===2&&JSON.stringify(r)===b&&JSON.stringify(n.generations[0])===JSON.stringify(r.generations[0])&&n.generations[1].view.rows.some(x=>x.explanations.some(s=>s.includes('prudence')))});
 test('registre de rendez-vous externe divergent refusé',()=>{const r=first(),c=next(r);c.input.ledger.revision++;return reject(()=>savePreview(r,c))});
 test('horloge rétrograde refusée',()=>{const r=first(),c=next(r);c.now=c.input.now=r.generations[0].createdAt-1;return reject(()=>savePreview(r,c))});
 test('deux décisions différentes au même instant refusées',()=>{const r=first(),c=next(r);c.now=c.input.now=r.generations[0].createdAt;return reject(()=>savePreview(r,c))});
 test('historique de réévaluation non modifié',()=>{const r=first(),n=savePreview(r,next(r));return JSON.stringify(n.generations[1].ledger.lastAssessment)===JSON.stringify(r.initialLedger.lastAssessment)});
 test('génération corrompue refusée',()=>{const r=first();r.generations[0].revision=2;return reject(()=>validateRegister(r))});
 test('date de génération corrompue refusée',()=>{const r=first();r.generations[0].asOf='2026-01-01';return reject(()=>validateRegister(r))});
 test('diagnostic sans calendrier ni dates privées',()=>{const s=JSON.stringify(publicSummary(first()));return !s.includes('2026')&&!s.includes('rows')&&!s.includes('ledger')});
 test('aucune ouverture de base réelle',()=>reject(()=>openFixture('cyclocoach-real')));
 test('mode réel refusé',()=>{const a=make();return reject(()=>savePreview(a.register,{...a.cmd,mode:'live'}))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export async function runBrowserTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}};
 const name='cyclocoach-r15f-fixture-browser',a=input(),cmd={mode:'simulation',input:a,expectedRevision:0,now:a.now};let db;
 await dropFixture(name);
 try{
  db=await openFixture(name);
  await test('écriture atomique initiale',async()=>{const r=await writeFixture(db,cmd,{initializeLedger:a.ledger});return r.revision===1});
  db.close();db=await openFixture(name);
  await test('fermeture et réouverture conservent génération',async()=>{const r=await readFixture(db);return r.revision===1&&r.generations[0].ledger.months.length===1});
  const old=await readFixture(db),b=input();b.ledger=latestLedger(old);b.now+=1000;b.journal=journal([[0,{fatigue:'high'}]]);const c={mode:'simulation',input:b,expectedRevision:1,now:b.now};
  await test('annulation transactionnelle conserve ancien état',async()=>{let n=0;try{await writeFixture(db,c,{active:()=>++n===1});return false}catch{return JSON.stringify(await readFixture(db))===JSON.stringify(old)}});
  await test('deux écritures concurrentes même révision : une seule réussit',async()=>{const results=await Promise.allSettled([writeFixture(db,c),writeFixture(db,c)]);return results.filter(r=>r.status==='fulfilled').length===1&&(await readFixture(db)).revision===2});
  await test('génération précédente reste intacte',async()=>JSON.stringify((await readFixture(db)).generations[0])===JSON.stringify(old.generations[0]));
 }finally{db?.close();await dropFixture(name)}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
