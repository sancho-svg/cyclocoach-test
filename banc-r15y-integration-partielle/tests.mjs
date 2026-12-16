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

import {reviewIntegratedDay,publicSummary} from './bridge.mjs';
import {emptyJournal,appendScenario} from '../banc-r15m-journal-budget/journal.mjs';
import {fixture as guided} from '../banc-r14o-protocoles-guides/tests.mjs';
function make(n=14,opts={}){
 const x=fixture({...opts,confirm:false,recentGap:true}),c=x.calendar;
 c.ledger=applySelection(c.ledger,c.snapshot,{expectedRevision:0,source:c.snapshot.source,asOf:c.snapshot.asOf,attestation:'all-cycling-sessions-recorded-in-local-days',dates:c.inv.rows.slice(42-n,42).map(r=>r.date)});
 return {mode:'simulation',calendar:c,input:x.input,budgetJournal:emptyJournal(),environment:x.environment,conditions:x.conditions};
}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=(a=make())=>reviewIntegratedDay(a),today=r=>r.central.calendar.rows.find(x=>x.today);
 test('historique partiel : illustration distincte du créneau à réexaminer',()=>{const r=run();return r.status==='illustration-only'&&r.illustration.minutes===30&&today(r).slot==='review-required'&&!r.slotChanged});
 test('historique complet renvoyé vers planificateur existant',()=>run(make(42)).status==='full-calendar-review');
 test('historique récent incomplet ne produit pas illustration',()=>run(make(1)).illustration===null);
 test('fatigue actuelle prime',()=>{const a=make();a.input.journal=journal([[0,{fatigue:'high'}]]);return run(a).illustration===null});
 test('alerte de santé prime',()=>{const a=make();a.input.journal=journal([[0,{health:'warning'}]]);return run(a).status==='stop'});
 test('sortie déjà réalisée ne produit pas illustration',()=>run(make(14,{todayRide:true})).illustration===null);
 test('charge élevée ne produit pas illustration',()=>run(make(14,{heavy:true})).illustration===null);
 test('mois sans séance guidée enregistrée ne produit pas illustration',()=>{const a=make();a.input.ledger=emptyLedger({historyVerified:true,lastAssessment:{date:'2026-07-01',kind:'reference-no-power'}});return run(a).illustration===null});
 test('météo inconnue ne produit pas illustration',()=>{const a=make();a.conditions.weather='unknown';return run(a).illustration===null});
 test('indisponibilité ne produit pas illustration',()=>{const a=make();a.input.availability=setAvailability(a.input.availability,{asOf:localDay(a.input.now),expectedRevision:a.input.availability.revision,explicit:true,selected:[]},a.input.now);return run(a).illustration===null});
 test('budget récent non qualifié conserve protection centrale',()=>{const a=make(),p=guided(),date='2026-12-15';p.selection.preview.ledger.months[1].date=date;p.selection.preview.rows[0].date=date;const scenario={mode:'simulation',input:p,cardiac:{source:'simulation-fixture',profileRevision:p.profile.revision,rest:60,threshold:150,max:180},classification:{source:'simulation-fixture',profileRevision:p.profile.revision,themeId:p.profile.themeId,sessionId:p.sessionId,intensity:'demanding'},date,planId:'guided-A'};a.budgetJournal=appendScenario({mode:'simulation',journal:emptyJournal(),expectedRevision:0,recordedAt:Date.parse(date+'T07:00:00Z'),kind:'guided',scenario});const r=run(a);return r.illustration===null&&today(r).reasons.includes('same-day-evidence-unqualified')});
 test('sources intactes et résumé privé',()=>{const a=make(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&!JSON.stringify(publicSummary(r)).includes('2026')&&!r.activePrescription});
 test('mode réel interdit',()=>reject(()=>run({...make(),mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
