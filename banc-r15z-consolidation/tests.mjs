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

import {buildPreparatoryReview,inspectPreparatoryReview,publicSummary} from './context.mjs';
import {empty as emptyWellbeing} from '../banc-r10s-wellbeing-journal/journal.mjs';
import {emptyAvailability} from '../banc-r11n-disponibilites/availability.mjs';
function make(n=14,opts={}){
 const x=fixture({...opts,confirm:false,recentGap:true}),c=x.calendar;
 c.ledger=applySelection(c.ledger,c.snapshot,{expectedRevision:0,source:c.snapshot.source,asOf:c.snapshot.asOf,attestation:'all-cycling-sessions-recorded-in-local-days',dates:c.inv.rows.slice(42-n,42).map(r=>r.date)});
 return {calendar:{...c,confirmationStorePresent:true},journal:{present:true,value:x.input.journal},availability:{present:true,value:x.input.availability},now:x.input.now};
}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=(a=make())=>buildPreparatoryReview(a);
 test('14 confirmations et 28 journées inconnues sans imputation',()=>{const r=run();return r.confirmedDays===14&&r.unknownDays===28&&!r.missingDaysImputed});
 test('aucune séance ni durée activée même avec historique complet',()=>{const r=run(make(42));return r.rows.every(x=>x.slot!=='candidate'&&x.minutes===null)&&!r.activePrescription});
 test('intégrations non raccordées explicites',()=>run().missing.length===4);
 test('aucune donnée fictive de performance injectée',()=>run().missing.includes('reference-cohorts-not-qualified'));
 test('indisponibilité conservée',()=>{const a=make();a.availability.value=setAvailability(a.availability.value,{asOf:localDay(a.now),expectedRevision:a.availability.value.revision,explicit:true,selected:[]},a.now);return run(a).todaySlot==='unavailable'});
 test('sortie déjà réalisée conservée',()=>run(make(14,{todayRide:true})).todaySlot==='already-recorded');
 test('alerte de santé conservée',()=>{const a=make();a.journal.value=journal([[0,{health:'warning'}]]);return run(a).caution==='stop-and-seek-medical-help'});
 test('journal absent ne crée pas de ressenti',()=>{const a=make();a.journal={present:false,value:emptyWellbeing()};return run(a).wellbeing.currentObservation==='missing-today'});
 test('disponibilité absente reste inconnue',()=>{const a=make();a.availability={present:false,value:emptyAvailability()};return run(a).todaySlot==='unknown'});
 test('registre absent avec données refusé',()=>{const a=make();a.journal.present=false;return reject(()=>run(a))});
 test('sources intactes et résumé sans dates ni valeurs',()=>{const a=make(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&!JSON.stringify(publicSummary(r)).includes('2026')&&!Object.hasOwn(publicSummary(r),'load')});
 test('aucune estimation physiologique',()=>{const r=run();return !r.recoveryEstimated&&!r.fitnessEstimated&&!r.exerciseClearance});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
