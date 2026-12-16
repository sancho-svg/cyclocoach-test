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

import {summarizeHistory,publicSummary,readOptionalExisting,inspectLocalHistory} from './reader.mjs';
import {empty as emptyWellbeing} from '../banc-r10s-wellbeing-journal/journal.mjs';
import {emptyAvailability} from '../banc-r11n-disponibilites/availability.mjs';
function make(opts={}){
 const x=fixture(opts);
 return {calendar:{...x.calendar,confirmationStorePresent:true},journal:{present:true,value:x.input.journal},availability:{present:true,value:x.input.availability},now:x.input.now};
}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=(a=make())=>summarizeHistory(a);
 test('charge et durée relues sur le même inventaire',()=>{const r=run();return r.activities===21&&r.confirmedDays===42&&r.duration.windows[2].byKind.road.medianDeclaredMinutes===85&&r.recordedLoad.windows.long.recordedDays===21});
 test('route et intérieur séparés',()=>{const r=run(make({kind:'indoor'}));return r.duration.windows[2].byKind.road.sessions===0&&r.duration.windows[2].byKind.indoor.medianDeclaredMinutes===45});
 test('absence de confirmations ne devient pas repos',()=>{const r=run(make({confirm:false}));return r.confirmedDays===0&&!r.recordedLoad.restInferred&&!r.recordedLoad.unknownDaysImputed});
 test('absence de journal et disponibilité explicites',()=>{const a=make();a.journal={present:false,value:emptyWellbeing()};a.availability={present:false,value:emptyAvailability()};const r=run(a);return !r.wellbeing.storePresent&&r.wellbeing.currentObservation==='missing-today'&&!r.availability.storePresent});
 test('absence de registre de confirmations signalée',()=>{const a=make({confirm:false});a.calendar.confirmationStorePresent=false;return !run(a).confirmationStorePresent});
 test('activité du jour exclue de la référence de durée',()=>{const r=run(make({todayRide:true}));return r.duration.windows[2].byKind.road.sessions===21&&r.duration.todayExcluded});
 test('aucune prescription et aucune estimation physiologique',()=>{const r=run();return !r.activePrescription&&!r.recoveryEstimated&&!r.fitnessEstimated&&r.observedDataOnly});
 test('sources intactes et export de compteurs seulement',()=>{const a=make(),s=JSON.stringify(a),r=run(a),p=publicSummary(r);return s===JSON.stringify(a)&&!p.localHistoryRead&&!p.privateValuesExported&&!JSON.stringify(p).includes('2026')&&!Object.hasOwn(p,'recordedLoad')});
 test('calendrier divergent refusé',()=>{const a=make();a.calendar.inv.asOf='2026-12-15';return reject(()=>run(a))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
export async function runBrowserTests(){
 const checks=[],test=async(name,f)=>{try{checks.push({name,ok:(await f())===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=async f=>{try{await f();return false}catch{return true}};
 const name='cyclocoach-r15u-fixture-optional';
 const drop=()=>new Promise((ok,no)=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=ok;r.onerror=r.onblocked=no});
 await drop();
 try{
  await test('base absente non créée, état manquant explicite',async()=>{const r=await readOptionalExisting(name,()=>{throw Error('unexpected-read')},()=>null);return !r.present&&r.value===null&&!(await indexedDB.databases()).some(x=>x.name===name)});
  await test('base existante lue sans modification',async()=>{await new Promise((ok,no)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('fixture').put('original','value');r.onsuccess=()=>{r.result.close();ok()};r.onerror=no});const read=db=>new Promise((ok,no)=>{const tx=db.transaction('fixture','readonly'),r=tx.objectStore('fixture').get('value');tx.oncomplete=()=>ok(r.result);tx.onabort=tx.onerror=no});const r=await readOptionalExisting(name,read,()=>null);return r.present&&r.value==='original'});
  await test('autre base refusée',()=>reject(()=>readOptionalExisting('unrelated-real-database',()=>null,()=>null)));
  await test('lecture réelle sans action explicite refusée',()=>reject(()=>inspectLocalHistory({explicit:false})));
  await test('lecture réelle réseau actif refusée',()=>reject(()=>inspectLocalHistory({explicit:true})));
 }finally{await drop()}
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
