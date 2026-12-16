import {openRegister,readRegister,inspectRegister,writeDeclaration,dropFixture} from './store.mjs';
const now=()=>Date.parse('2026-12-16T12:00:00Z'),cmd={explicit:true,expectedRevision:0,status:'declared-assessment',date:'2026-06-16',method:'reference-no-power'};
export async function runBrowserTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const name='cyclocoach-r16b-fixture-store';let db;await dropFixture(name);
 try{
 await test('lecture absente ne crée pas de base',async()=>{const r=await inspectRegister(name);return !r.present&&r.register.revision===0&&!(await indexedDB.databases()).some(x=>x.name===name)});
 await test('initialisation explicite obligatoire',()=>reject(()=>openRegister(name,{create:true})));
 db=await openRegister(name,{create:true,explicit:true});
 await test('interruption transactionnelle sans modification',async()=>{let n=0;return await reject(()=>writeDeclaration(db,cmd,{now,active:()=>++n<3}))&&(await readRegister(db)).revision===0});
 await test('écriture puis relecture',async()=>{const r=await writeDeclaration(db,cmd,{now});return r.committed&&r.postWriteVerified&&r.register.revision===1});
 await test('révision périmée refusée',()=>reject(()=>writeDeclaration(db,cmd,{now})));
 await test('réouverture conserve la déclaration',async()=>{db.close();db=await openRegister(name);return (await readRegister(db)).events[0].method==='reference-no-power'});
 await test('deux écritures concurrentes : un ajout',async()=>{const c={...cmd,expectedRevision:1,date:'2026-12-15'},r=await Promise.allSettled([writeDeclaration(db,c,{now}),writeDeclaration(db,c,{now})]);return r.filter(x=>x.status==='fulfilled').length===1&&(await readRegister(db)).revision===2});
 await test('base étrangère et suppression réelle interdites',async()=>await reject(()=>openRegister('unrelated'))&&await reject(()=>dropFixture('cyclocoach-r16b-declared-appointments-v1')));
 }finally{db?.close();await dropFixture(name)}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
