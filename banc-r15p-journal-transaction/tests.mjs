import {openFixture,dropFixture,readFixture,readRevision,saveFixture,publicSummary} from './store.mjs';
import {fixture} from '../banc-r14o-protocoles-guides/tests.mjs';
function command(n=1){
 const input=fixture(),date='2026-12-'+(19+n);input.selection.preview.ledger.months[1].date=date;input.selection.preview.rows[0].date=date;
 const scenario={mode:'simulation',input,cardiac:{source:'simulation-fixture',profileRevision:input.profile.revision,rest:60,threshold:150,max:180},classification:{source:'simulation-fixture',profileRevision:input.profile.revision,themeId:input.profile.themeId,sessionId:input.sessionId,intensity:'demanding'},date,planId:'guided-'+n};
 return {mode:'simulation',expectedRevision:n-1,recordedAt:Date.parse('2026-12-19T12:00:00Z')+n*1000,kind:'guided',scenario};
}
export async function runBrowserTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const name='cyclocoach-r15p-fixture-browser',same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);let db,one,two;
 await dropFixture(name);
 try{
  db=await openFixture(name);
  await test('base vierge et aucune donnée réelle',async()=>(await readFixture(db)).revision===0);
  await test('premier ajout atomique et relecture',async()=>{one=await saveFixture(db,command());return one.revision===1&&one.readbackVerified&&same(one.journal,await readFixture(db))});
  await test('fermeture et réouverture conservent le budget',async()=>{db.close();db=await openFixture(name);return same(one.journal,await readFixture(db))});
  await test('révision périmée refusée',()=>reject(()=>saveFixture(db,command())));
  await test('interruption avant écriture laisse génération intacte',async()=>{let calls=0;return await reject(()=>saveFixture(db,command(2),{active:()=>++calls<4}))&&(await readFixture(db)).revision===1});
  await test('deuxième génération et ancienne génération intacte',async()=>{two=await saveFixture(db,command(2));return two.revision===2&&same(await readRevision(db,1),one.journal)});
  await test('deux écrivains concurrents : un seul ajout',async()=>{const b=await openFixture(name);try{const r=await Promise.allSettled([saveFixture(db,command(3)),saveFixture(b,command(3))]);return r.filter(x=>x.status==='fulfilled').length===1&&(await readFixture(db)).revision===3}finally{b.close()}});
  await test('diagnostic sans budget privé',()=>{const x=publicSummary(two);return x.readbackVerified&&!x.privateValuesExported&&!x.sourceAuthenticityProven&&!JSON.stringify(x).includes('2026')});
  await test('corruption détectée, ancienne génération encore lisible',async()=>{
   await new Promise((ok,no)=>{const tx=db.transaction('journal','readwrite'),st=tx.objectStore('journal'),r=st.get('gen:3');r.onsuccess=()=>st.put({...r.result,payload:r.result.payload+' '},'gen:3');tx.oncomplete=ok;tx.onabort=tx.onerror=no});
   return await reject(()=>readFixture(db))&&same(await readRevision(db,2),two.journal);
  });
  await test('base hors préfixe refusée',()=>reject(()=>openFixture('cyclocoach-real')));
 }finally{db?.close();await dropFixture(name)}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
