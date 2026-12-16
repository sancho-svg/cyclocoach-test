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

import {reviewPartialHistory,publicSummary} from './decision.mjs';
function make(n=13,opts={}){
 const x=fixture({...opts,confirm:false,recentGap:true}),c=x.calendar;
 c.ledger=applySelection(c.ledger,c.snapshot,{expectedRevision:0,source:c.snapshot.source,asOf:c.snapshot.asOf,attestation:'all-cycling-sessions-recorded-in-local-days',dates:c.inv.rows.slice(42-n,42).map(r=>r.date)});
 return {mode:'simulation',calendar:c,journal:x.input.journal,availability:x.input.availability,now:x.input.now,environment:x.environment,conditions:x.conditions};
}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=(a=make())=>reviewPartialHistory(a);
 test('historique partiel récent confirmé permet seulement scénario limité',()=>{const r=run();return r.status==='limited-scenario-only'&&r.scenario.minutes===30&&!r.activePrescription});
 test('historique complet renvoyé vers planificateur existant',()=>run(make(42)).status==='full-calendar-review');
 test('jours récents non confirmés : réexamen',()=>run(make(1)).reason==='recent-history-needs-confirmation');
 test('charge élevée enregistrée même sans confirmation déclenche prudence',()=>run(make(0,{heavy:true})).reason==='high-recorded-load-review');
 test('fatigue élevée prime',()=>{const a=make();a.journal=journal([[0,{fatigue:'high'}]]);return run(a).reason==='wellbeing-caution'});
 test('alerte de santé prime',()=>{const a=make();a.journal=journal([[0,{health:'warning'}]]);return run(a).status==='stop'});
 test('ressenti actuel absent',()=>{const a=make();a.journal=journal([[1,{}]]);return run(a).reason==='current-wellbeing-missing'});
 test('activité aujourd’hui bloque deuxième séance',()=>run(make(13,{todayRide:true})).reason==='already-recorded');
 test('météo inconnue bloque route',()=>{const a=make();a.conditions.weather='unknown';return run(a).reason==='conditions-unqualified'});
 test('indisponibilité respectée',()=>{const a=make();a.availability=setAvailability(a.availability,{asOf:localDay(a.now),expectedRevision:a.availability.revision,explicit:true,selected:[]},a.now);return run(a).reason==='availability-unconfirmed'});
 test('intérieur référence distincte',()=>run(make(13,{kind:'indoor'})).scenario.minutes===30);
 test('aucune imputation ni récupération estimée',()=>{const r=run();return !r.missingDaysImputed&&!r.restInferred&&!r.recoveryEstimated&&!r.exerciseClearance});
 test('sources intactes et résumé sans dates ni valeurs',()=>{const a=make(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&!JSON.stringify(publicSummary(r)).includes('2026')});
 test('mode réel refusé',()=>reject(()=>run({...make(),mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
