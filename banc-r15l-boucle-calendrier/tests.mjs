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

import {reviewOrdinaryCalendar,publicSummary} from './calendar.mjs';
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const make=(opts={},ceiling=110)=>{const ordinary=fixture(opts),r=previewOrdinaryDay(ordinary);return {mode:'simulation',ordinary,planId:'ordinary-A',profile:{source:'simulation-fixture',date:r.date,environment:r.environment,goal:r.goal,candidate:r.scenario?.candidate??'endurance',rest:60,threshold:150,max:180,ceiling,edge:[90,100],main:[100,Math.min(ceiling,125)]}}};
 const run=(a=make())=>reviewOrdinaryCalendar(a);
 const today=r=>r.calendar.rows.find(x=>x.today),fri=r=>r.calendar.rows.find(x=>x.date==='2026-12-18');
 test('budget faible conserve le scénario ordinaire et le créneau futur',()=>{const r=run();return r.status==='scenario-only'&&r.forecastAccepted&&r.scenarioMinutes===85&&fri(r).slot==='candidate'});
 test('charge prévue élevée protège le créneau suivant si cumul admissible',()=>{const r=run(make({recentGap:true},135));return r.forecastAccepted&&fri(r).slot==='coach-rest'&&r.removedCandidates>=1});
 test('cumul réel et prévu important impose réexamen du jour',()=>{const r=run(make({},135));return !r.forecastAccepted&&r.status==='deferred'&&today(r).slot==='review-required'&&r.scenarioMinutes===null});
 test('charge réelle récente prime sur budget envisagé',()=>{const r=run(make({heavy:true}));return !r.forecastAccepted&&today(r).slot==='coach-rest'});
 test('historique incomplet bloque le budget',()=>!run(make({confirm:false})).forecastAccepted);
 test('séance déjà réalisée ne peut pas être doublée',()=>{const r=run(make({todayRide:true}));return !r.forecastAccepted&&today(r).slot==='already-recorded'});
 test('intérieur reste calculé séparément',()=>run(make({kind:'indoor'})).scenarioMinutes===45);
 test('prévision externe refusée',()=>{const a=make();a.ordinary.input.forecast=[{date:'2026-12-16'}];return reject(()=>run(a))});
 test('rendez-vous prioritaire ne devient pas séance ordinaire',()=>{const a=make();a.ordinary.input.ledger=emptyLedger({historyVerified:true,lastAssessment:{date:'2026-07-01',kind:'reference-no-power'}});return !run(a).forecastAccepted});
 test('fatigue actuelle élevée bloque budget',()=>{const a=make();a.ordinary.input.journal=journal([[0,{fatigue:'high'}]]);return !run(a).forecastAccepted});
 test('aucun repos réalisé ni récupération future présumés',()=>{const r=run(make({recentGap:true},135));return !r.futureRecoveryInferred&&!r.activePrescription&&r.calendar.rows.every(x=>x.restActuallyCompleted!==true)});
 test('données sources intactes et résumé sans dates ni FC',()=>{const a=make(),s=JSON.stringify(a),r=run(a),p=JSON.stringify(publicSummary(r));return s===JSON.stringify(a)&&!p.includes('2026')&&!p.includes('heartBand')});
 test('météo inconnue bloque route',()=>{const a=make();a.ordinary.conditions.weather='unknown';return !run(a).forecastAccepted});
 test('mode réel refusé',()=>reject(()=>run({...make(),mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
