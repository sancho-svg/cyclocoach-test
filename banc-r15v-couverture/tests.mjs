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

import {assessCoverage,publicSummary} from './coverage.mjs';
const dates=(x,n)=>x.calendar.inv.rows.slice(42-n,42).map(r=>r.date);
function make(n=13,opts={}){
 const x=fixture({...opts,confirm:false}),c=x.calendar;
 c.ledger=applySelection(c.ledger,c.snapshot,{expectedRevision:0,source:c.snapshot.source,asOf:c.snapshot.asOf,attestation:'all-cycling-sessions-recorded-in-local-days',dates:dates(x,n)});
 return {calendar:c,now:x.input.now};
}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=(a=make())=>assessCoverage(a);
 test('13 jours confirmés, 29 inconnus',()=>{const r=run();return r.confirmedDays===13&&r.unknownDays===29&&!r.completeDailyTrendAvailable});
 test('référence de durée disponible malgré couverture incomplète',()=>run().duration.windows[2].byKind.road.medianDeclaredMinutes===85);
 test('charge enregistrée descriptive indépendante des confirmations',()=>{const r=run(make(0));return r.recordedLoad.windows.long.recordedDays===21&&!r.restInferred});
 test('trois jours récents prioritaires',()=>{const r=run(make(0));return r.confirmationQueue.slice(0,3).every(x=>x.priority==='last-3-days')});
 test('confirmation partielle des jours récents sans obligation historique',()=>{const r=run(make(3));return r.windows.recent3.confirmed===3&&r.windows.recent7.missing===4&&!r.completeDailyTrendAvailable});
 test('jour avec activité mais non confirmé distingué',()=>run(make(0)).rows.some(x=>x.status==='recorded-unconfirmed'));
 test('jour sans enregistrement mais non confirmé reste inconnu',()=>run(make(0)).rows.some(x=>x.status==='unknown'&&!x.recordedEvidenceAvailable));
 test('aujourd’hui jamais proposé à confirmation',()=>{const r=run(make(0,{todayRide:true}));return r.confirmationQueue.every(x=>x.date<r.asOf)&&r.todayExcludedFromConfirmation});
 test('historique complet borné permet la tendance sans récupération présumée',()=>{const r=run(make(42));return r.completeDailyTrendAvailable&&!r.recoveryEstimated});
 test('jour confirmé non borné signalé distinctement',()=>{const a=make(42);a.calendar.c.rows[40].upper=null;a.calendar.c.rows[40].strictUpper=null;const r=run(a);return r.windows.recent3.unboundedConfirmed===1&&!r.completeDailyTrendAvailable});
 test('confirmation devenue périmée à revoir',()=>{const a=make(13);a.calendar.ledger.records[0].tokens=['obsolete'];const r=run(a);return r.confirmationQueue.some(x=>x.stale&&x.status==='reconfirm')});
 test('sources intactes et résumé sans dates ou valeurs de charge',()=>{const a=make(),s=JSON.stringify(a),r=run(a),p=publicSummary(r);return s===JSON.stringify(a)&&!JSON.stringify(p).includes('2026')&&!Object.hasOwn(p,'recordedLoad')&&!p.automaticConfirmation});
 test('date divergente refusée',()=>{const a=make();a.now+=DAY;return reject(()=>run(a))});
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
