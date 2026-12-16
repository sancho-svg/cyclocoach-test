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

import {emptyJournal,appendScenario} from '../banc-r15m-journal-budget/journal.mjs';
import {reconcileDailyBudget,publicSummary} from './reconcile.mjs';
function make(lo=45,hi=lo){
 const ordinary=fixture(),r=previewOrdinaryDay(ordinary),recordedAt=ordinary.input.now;
 const scenario={mode:'simulation',ordinary,planId:'ordinary-A',profile:{source:'simulation-fixture',date:r.date,environment:r.environment,goal:r.goal,candidate:r.scenario.candidate,rest:60,threshold:150,max:180,ceiling:110,edge:[90,100],main:[100,110]}};
 const journal=appendScenario({mode:'simulation',journal:emptyJournal(),expectedRevision:0,recordedAt,kind:'ordinary',scenario});
 const now=Date.parse('2026-12-17T12:00:00Z'),d=n=>new Date(now+n*DAY).toISOString().slice(0,10);
 const trend={rows:Array.from({length:43},(_,i)=>({date:d(i-42),closed:i<42,strictLower:i===41?lo:0,strictUpper:i===41?hi:0,recordedSessions:i===41?1:0}))};
 const planning={asOf:d(0),restModel:'R14Z-v1',simulation:true,activePrescription:false,plannedSlots:3,removedCandidates:0,rows:Array.from({length:3},(_,i)=>({date:d(i),editable:true,status:'available',slot:'candidate',decision:'session-opportunity',reasons:[]}))};
 const start=recordedAt+3600000;
 const evidence=[{source:'simulation-fixture',date:r.date,planId:scenario.planId,recordedAt,inventoryComplete:true,startLogRead:true,startEventAt:start,matchedActivityId:'a1',intervals:[{id:'a1',start,end:start+5100000}]}];
 return {mode:'simulation',journal,planning,trend,now,evidence};
}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=(a=make())=>reconcileDailyBudget(a);
 test('séance ordinaire réellement dérivée des bancs R15J à R15L',()=>{const a=make();return a.journal.records[0].kind==='ordinary'&&a.journal.records[0].recordedBeforeDay===false&&run(a).comparisons[0].timingQualified});
 test('dépassement du budget et protection des deux jours',()=>{const r=run();return r.comparisons[0].status==='above-budget'&&r.planning.rows.slice(0,2).every(x=>x.slot==='review-required')&&r.planning.rows[2].slot==='candidate'});
 test('charge inférieure conserve le calendrier sans rattrapage',()=>{const r=run(make(10));return r.comparisons[0].status==='below-budget'&&r.planning.plannedSlots===3&&!r.catchUpRecommended&&!r.recoveryEstimated});
 test('intervalle chevauchant plafond déclenche réexamen',()=>{const r=run(make(10,45));return r.comparisons[0].status==='overlap-budget'&&r.planning.rows[0].slot==='review-required'});
 test('preuve absente ne permet pas de comparaison',()=>{const a=make();a.evidence=[];const r=run(a);return r.comparisons[0].status==='unqualified'&&r.planning.rows[0].slot==='review-required'});
 test('preuve non liée refusée',()=>{const a=make();a.evidence[0].planId='wrong';return reject(()=>run(a))});
 test('preuve dupliquée refusée',()=>{const a=make();a.evidence.push({...a.evidence[0]});return reject(()=>run(a))});
 test('repos préexistant conservé même si charge inférieure',()=>{const a=make(10);a.planning.rows[0].slot='coach-rest';a.planning.plannedSlots=2;return run(a).planning.rows[0].slot==='coach-rest'});
 test('indisponibilité conservée',()=>{const a=make();a.planning.rows[0].slot=a.planning.rows[0].status='unavailable';a.planning.plannedSlots=2;return run(a).planning.rows[0].slot==='unavailable'});
 test('jour incomplet impose réexamen',()=>{const a=make();a.trend.rows[41].closed=false;return run(a).comparisons[0].status==='unqualified'});
 test('aucune modification des sources, aucune preuve réelle',()=>{const a=make(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&!r.clockProofEstablished&&!r.activePrescription&&!JSON.stringify(publicSummary(r)).includes('2026')});
 test('mode réel refusé',()=>reject(()=>run({...make(),mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
