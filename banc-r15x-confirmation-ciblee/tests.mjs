import {previewOrdinaryDay} from '../banc-r15j-duree-calendrier/ordinary.mjs';
import {input,journal} from '../banc-r14m-reservation/fixtures.mjs';
import {localInventory,localDay} from '../banc-r10h-local-calendar/local.mjs';
import {dayInventory,emptyLedger as emptyConfirmation,applySelection} from '../banc-r10o-local-confirmations/ledger.mjs';
import {emptyLedger} from '../banc-r14a-rendez-vous/appointments.mjs';
import {setAvailability} from '../banc-r11n-disponibilites/availability.mjs';
const DAY=86400000,EPOCH=631065600000;
function fixture({kind='road',confirm=true,todayRide=false,heavy=false,recentGap=false}={}){
 const a=input(),now=a.now,date=localDay(now),end=Date.parse(date+'T00:00:00Z');
 const activities=[];
 for(let i=0;i<43;i++){
  if(recentGap&&i===40)continue;
  if(i===42?!todayRide:i%2!==0&&!(heavy&&i===41))continue;
  const start=end+(i-42)*DAY+8*3600000,minutes=kind==='road'?85:45;
  activities.push({primary:{source:'coros',id:(i+1).toString(16).padStart(64,'0')},alternate:null,proof:'coros-only',kind,reviewKey:JSON.stringify([(start-EPOCH)/1000,minutes*60000,minutes*60000,kind==='road'?3000000:null,2,kind==='road'?7:6,kind])});
 }
 const catalog={source:['a','b','c'].map(x=>x.repeat(64)),manifest:{schema:'R8F-private-manifest-v1',activities}},inv=localInventory(catalog,now),snapshot=dayInventory(catalog,now),c={schema:'R10M-conditional-load-v1',strictUnchanged:true,calendarConfirmed:false,imputed:false,activePrescription:false,rows:inv.rows.map((r,i)=>{const value=r.overlaps?(heavy&&i===41?80:20):null;return {date:r.date,todayOpen:i===42,recordedSessions:r.overlaps,strictLower:value,strictUpper:value,lower:value,upper:value}})};
 let ledger=emptyConfirmation();
 if(confirm)ledger=applySelection(ledger,snapshot,{expectedRevision:0,source:snapshot.source,asOf:date,attestation:'all-cycling-sessions-recorded-in-local-days',dates:inv.rows.slice(0,42).map(r=>r.date)});
 a.availability=setAvailability(a.availability,{asOf:date,expectedRevision:a.availability.revision,explicit:true,selected:[date,new Date(end+2*DAY).toISOString().slice(0,10),new Date(end+5*DAY).toISOString().slice(0,10)]},now);
 // The ordinary slot must not be used by a second special appointment.
 a.ledger={...emptyLedger({historyVerified:true,lastAssessment:{date:'2026-07-01',kind:'reference-no-power'}}),revision:1,months:[{month:date.slice(0,7),kind:'guided',state:'completed',date:date.slice(0,7)+'-01',reason:null,result:null}]};
 return {mode:'simulation',calendar:{c,inv,snapshot,ledger,activities:inv.activities},input:a,goal:'endurance',environment:kind,conditions:{source:'simulation-fixture',date,environment:kind,environmentQualified:true,routeQualified:true,weather:'safe'}};
}

import {confirmationPreview,addConfirmations,publicSummary} from './confirm.mjs';
import {reconcile} from '../banc-r10o-local-confirmations/ledger.mjs';
function make(){
 const x=fixture({confirm:false}),c=x.calendar,dates=c.inv.rows.slice(22,35).map(r=>r.date);
 c.ledger=applySelection(c.ledger,c.snapshot,{expectedRevision:0,source:c.snapshot.source,asOf:c.snapshot.asOf,attestation:'all-cycling-sessions-recorded-in-local-days',dates});
 return {c,now:x.input.now};
}
function command(a,dates=[a.c.inv.rows[41].date]){return {explicit:true,expectedRevision:a.c.ledger.revision,asOf:a.c.snapshot.asOf,dates}}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const add=(a=make(),cmd=command(a))=>addConfirmations(a.c.ledger,a.c,cmd,a.now);
 test('sept journées passées seulement et aucune présélection',()=>{const a=make(),p=confirmationPreview(a.c,a.now);return p.rows.length===7&&p.selectedByDefault.length===0&&p.rows.every(r=>r.date<p.asOf)});
 test('ajout explicite conserve 13 confirmations antérieures',()=>{const a=make(),n=add(a);return n.records.length===14&&n.revision===2&&a.c.ledger.records.every(r=>JSON.stringify(r)===JSON.stringify(n.records.find(q=>q.date===r.date)))});
 test('plusieurs jours récents ajoutés sans autre changement',()=>{const a=make(),n=add(a,command(a,a.c.inv.rows.slice(39,42).map(r=>r.date)));return reconcile(n,a.c.snapshot).valid.length===16});
 test('confirmation sans activité enregistrée nécessite décision explicite',()=>{const a=make();return reject(()=>add(a,{...command(a),explicit:false}))});
 test('date du jour interdite',()=>{const a=make();return reject(()=>add(a,command(a,[a.c.snapshot.asOf])))});
 test('date ancienne hors liste interdite',()=>{const a=make();return reject(()=>add(a,command(a,[a.c.inv.rows[10].date])))});
 test('aucune date ou doublon refusés',()=>{const a=make(),d=a.c.inv.rows[41].date;return reject(()=>add(a,command(a,[])))&&reject(()=>add(a,command(a,[d,d])))});
 test('révision divergente refusée',()=>{const a=make();return reject(()=>add(a,{...command(a),expectedRevision:0}))});
 test('jour déjà confirmé non réécrit',()=>{const a=make();a.c.ledger=add(a);return reject(()=>add(a))});
 test('ancien enregistrement périmé conservé sans le reconfirmer',()=>{const a=make();a.c.ledger.records[0].tokens=['obsolete'];const old=JSON.stringify(a.c.ledger.records[0]),n=add(a);return JSON.stringify(n.records[0])===old&&reconcile(n,a.c.snapshot).stale.length===1});
 test('jour récent périmé peut être confirmé explicitement',()=>{const a=make();a.c.ledger=add(a);a.c.ledger.records.at(-1).tokens=['obsolete'];const n=add(a);return reconcile(n,a.c.snapshot).stale.length===0&&n.records.length===14});
 test('sources intactes et résumé sans dates',()=>{const a=make(),s=JSON.stringify(a);add(a);const p=publicSummary(confirmationPreview(a.c,a.now));return s===JSON.stringify(a)&&!JSON.stringify(p).includes('2026')&&!p.automaticConfirmation});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}

import {commitFixture} from './confirm.mjs';
export async function runBrowserTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const name='cyclocoach-r15x-fixture-transaction',drop=()=>new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=ok;r.onerror=r.onblocked=no});
 const a=make(),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);let db;
 await drop();
 try{
  db=await new Promise((ok,no)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('ledger').put(a.c.ledger,'head');r.onsuccess=()=>ok(r.result);r.onerror=no});
  const read=()=>new Promise((ok,no)=>{const tx=db.transaction('ledger','readonly'),r=tx.objectStore('ledger').get('head');tx.oncomplete=()=>ok(r.result);tx.onabort=tx.onerror=no});
  await test('interruption avant écriture laisse registre intact',async()=>{let calls=0;return await reject(()=>commitFixture(db,a.c,command(a),a.now,{active:()=>++calls<2}))&&same(await read(),a.c.ledger)});
  await test('ajout transactionnel relu et ancien historique intact',async()=>{const r=await commitFixture(db,a.c,command(a),a.now);return same(await read(),r)&&r.records.length===14&&a.c.ledger.records.every(x=>same(x,r.records.find(q=>q.date===x.date)))});
  await test('seconde écriture périmée refusée',()=>reject(()=>commitFixture(db,a.c,command(a),a.now)));
  await test('deux demandes concurrentes : une seule modification',async()=>{a.c.ledger=await read();const cmd=command(a,[a.c.inv.rows[40].date]);const r=await Promise.allSettled([commitFixture(db,a.c,cmd,a.now),commitFixture(db,a.c,cmd,a.now)]);return r.filter(x=>x.status==='fulfilled').length===1&&(await read()).records.length===15});
  await test('relecture après fermeture conserve les ajouts',async()=>{const old=await read();db.close();db=await new Promise((ok,no)=>{const r=indexedDB.open(name,1);r.onsuccess=()=>ok(r.result);r.onerror=no});return same(await read(),old)});
 }finally{db?.close();await drop()}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
