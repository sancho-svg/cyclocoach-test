import {openFixture,dropFixture,readFixture,readRevision,saveFixture} from '../banc-r15p-journal-transaction/store.mjs';
import {fixture} from '../banc-r14o-protocoles-guides/tests.mjs';
function command(n=1){
 const input=fixture(),date='2026-12-'+(19+n);input.selection.preview.ledger.months[1].date=date;input.selection.preview.rows[0].date=date;
 const scenario={mode:'simulation',input,cardiac:{source:'simulation-fixture',profileRevision:input.profile.revision,rest:60,threshold:150,max:180},classification:{source:'simulation-fixture',profileRevision:input.profile.revision,themeId:input.profile.themeId,sessionId:input.sessionId,intensity:'demanding'},date,planId:'guided-'+n};
 return {mode:'simulation',expectedRevision:n-1,recordedAt:Date.parse('2026-12-19T12:00:00Z')+n*1000,kind:'guided',scenario};
}
import {makeBackup,inspectBackup,mergeVerified,exportFixture,restoreFixture,publicSummary} from './backup.mjs';
export async function runBrowserTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const a='cyclocoach-r15p-fixture-backup-a',b='cyclocoach-r15p-fixture-backup-b',same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 let db,target,one,two,backup;
 await dropFixture(a);await dropFixture(b);
 try{
  db=await openFixture(a);target=await openFixture(b);
  one=(await saveFixture(db,command())).journal;two=(await saveFixture(db,command(2))).journal;backup=await exportFixture(db);
  await test('export complet vérifie toutes générations et empreinte',async()=>same(await inspectBackup(backup),two));
  await test('payload altéré refusé',()=>reject(()=>inspectBackup({...backup,payload:backup.payload+' '})));
  await test('restauration dans base vierge et relecture',async()=>{const r=await restoreFixture(target,backup,{expectedRevision:0});return r.restoredGenerations===2&&r.readbackVerified&&same(await readFixture(target),two)&&same(await readRevision(target,1),one)});
  await test('ancienne sauvegarde ne rétrograde jamais',async()=>{const r=await restoreFixture(target,await makeBackup(one),{expectedRevision:2});return r.restoredGenerations===0&&same(await readFixture(target),two)});
  await test('même sauvegarde sans duplication',async()=>{const r=await restoreFixture(target,backup,{expectedRevision:2});return r.restoredGenerations===0});
  await test('historique divergent refusé même avec empreinte correcte',async()=>{const j=structuredClone(two);j.records[0].upper+=1;return await reject(async()=>restoreFixture(target,await makeBackup(j),{expectedRevision:2}))&&same(await readFixture(target),two)});
  await test('révision périmée refusée',()=>reject(()=>restoreFixture(target,backup,{expectedRevision:1})));
  await test('complément atomique de générations',async()=>{target.close();await dropFixture(b);target=await openFixture(b);await saveFixture(target,command());const r=await restoreFixture(target,backup,{expectedRevision:1});return r.restoredGenerations===1&&same(await readFixture(target),two)});
  await test('interruption sans perte de la génération présente',async()=>{target.close();await dropFixture(b);target=await openFixture(b);await saveFixture(target,command());let n=0;return await reject(()=>restoreFixture(target,backup,{expectedRevision:1,active:()=>++n<=7}))&&same(await readFixture(target),one)});
  await test('fermeture et relecture après restauration',async()=>{const r=await restoreFixture(target,backup,{expectedRevision:1});target.close();target=await openFixture(b);return same(await readFixture(target),two)&&!publicSummary(r).privatePayloadExported&&!publicSummary(r).sourceAuthenticityProven});
  await test('ancienne génération corrompue empêche export',async()=>{await new Promise((ok,no)=>{const tx=db.transaction('journal','readwrite'),st=tx.objectStore('journal'),r=st.get('gen:1');r.onsuccess=()=>st.put({...r.result,payload:r.result.payload+' '},'gen:1');tx.oncomplete=ok;tx.onabort=tx.onerror=no});return await reject(()=>exportFixture(db))});
 }finally{db?.close();target?.close();await dropFixture(a);await dropFixture(b)}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
