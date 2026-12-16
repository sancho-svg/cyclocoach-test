import {previewOrdinaryDay,publicSummary} from './ordinary.mjs';
import {input,journal} from '../banc-r14m-reservation/fixtures.mjs';
import {localInventory,localDay} from '../banc-r10h-local-calendar/local.mjs';
import {dayInventory,emptyLedger as emptyConfirmation,applySelection} from '../banc-r10o-local-confirmations/ledger.mjs';
import {emptyLedger} from '../banc-r14a-rendez-vous/appointments.mjs';
import {setAvailability} from '../banc-r11n-disponibilites/availability.mjs';
const DAY=86400000,EPOCH=631065600000;
function fixture({kind='road',confirm=true,todayRide=false,heavy=false}={}){
 const a=input(),now=a.now,date=localDay(now),end=Date.parse(date+'T00:00:00Z');
 const activities=[];
 for(let i=0;i<43;i++){
  if(i===42?!todayRide:i%2!==0&&!(heavy&&i===41))continue;
  const start=end+(i-42)*DAY+8*3600000,minutes=kind==='road'?85:45;
  activities.push({primary:{source:'coros',id:(i+1).toString(16).padStart(64,'0')},alternate:null,proof:'coros-only',kind,reviewKey:JSON.stringify([(start-EPOCH)/1000,minutes*60000,minutes*60000,kind==='road'?3000000:null,2,kind==='road'?7:6,kind])});
 }
 const catalog={source:['a','b','c'].map(x=>x.repeat(64)),manifest:{schema:'R8F-private-manifest-v1',activities}},inv=localInventory(catalog,now),snapshot=dayInventory(catalog,now),c={schema:'R10M-conditional-load-v1',strictUnchanged:true,calendarConfirmed:false,imputed:false,activePrescription:false,rows:inv.rows.map((r,i)=>{const value=r.overlaps?(heavy&&i===41?80:20):null;return {date:r.date,todayOpen:i===42,recordedSessions:r.overlaps,strictLower:value,strictUpper:value,lower:value,upper:value}})};
 let ledger=emptyConfirmation();
 if(confirm)ledger=applySelection(ledger,snapshot,{expectedRevision:0,source:snapshot.source,asOf:date,attestation:'all-cycling-sessions-recorded-in-local-days',dates:inv.rows.slice(0,42).map(r=>r.date)});
 a.availability=setAvailability(a.availability,{asOf:date,expectedRevision:a.availability.revision,explicit:true,selected:[date]},now);
 // The ordinary slot must not be used by a second special appointment.
 a.ledger={...emptyLedger({historyVerified:true,lastAssessment:{date:'2026-07-01',kind:'reference-no-power'}}),revision:1,months:[{month:date.slice(0,7),kind:'guided',state:'completed',date:date.slice(0,7)+'-01',reason:null,result:null}]};
 return {mode:'simulation',calendar:{c,inv,snapshot,ledger,activities:inv.activities},input:a,goal:'endurance',environment:kind,conditions:{source:'simulation-fixture',date,environment:kind,environmentQualified:true,routeQualified:true,weather:'safe'}};
}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const run=(o=fixture())=>previewOrdinaryDay(o);
 test('historique route relu, scénario calculé par moteur existant',()=>{const r=run();return r.status==='scenario-only'&&r.scenario.scenarioMinutes===85&&r.durationEvidence[0].medianDeclaredMinutes===85&&!r.activePrescription});
 test('intérieur distinct et durée plus courte issue de son historique',()=>{const r=run(fixture({kind:'indoor'}));return r.status==='scenario-only'&&r.scenario.scenarioMinutes===45});
 test('objectif cadence utilise le plafond expérimental existant',()=>{const a=fixture();a.goal='cadence';return run(a).scenario.scenarioMinutes===60});
 test('calendrier incomplet conserve référence sans prescription',()=>{const r=run(fixture({confirm:false}));return r.status==='deferred'&&r.durationEvidence[1].medianDeclaredMinutes===85&&!r.historyComplete&&r.scenario===null});
 test('repos après charge récente prioritaire',()=>{const r=run(fixture({heavy:true}));return r.status==='deferred'&&r.calendarSlot==='coach-rest'});
 test('sortie déjà réalisée empêche séance supplémentaire',()=>run(fixture({todayRide:true})).calendarSlot==='already-recorded');
 test('fatigue déclarée empêche scénario',()=>{const a=fixture();a.input.journal=journal([[0,{fatigue:'high'}]]);return run(a).scenario===null});
 test('rendez-vous mensuel ne devient pas séance ordinaire',()=>{const a=fixture();a.input.ledger=emptyLedger({historyVerified:true,lastAssessment:{date:'2026-07-01',kind:'reference-no-power'}});return run(a).reason==='special-appointment'});
 test('météo inconnue bloque route',()=>{const a=fixture();a.conditions.weather='unknown';return run(a).reason==='conditions-unqualified'});
 test('conditions d’une autre date refusées',()=>{const a=fixture();a.conditions.date='2026-12-17';return run(a).reason==='conditions-unqualified'});
 test('une tendance fournie ne remplace jamais celle recalculée',()=>{const a=fixture();a.input.state=null;return run(a).status==='scenario-only'});
 test('inventaire et source divergents refusés',()=>{const a=fixture();a.calendar.inv.rows[40].overlaps++;return reject(()=>run(a))});
 test('données sources intactes et résumé non personnel',()=>{const a=fixture(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&!JSON.stringify(publicSummary(r)).includes('85')&&!r.exerciseClearance});
 test('mode réel interdit',()=>reject(()=>run({...fixture(),mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
