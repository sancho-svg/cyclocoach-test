// R15K — ordinary training conditional cardiac budget; simulation only.
// No new training zones: bands must come from an explicitly synthetic profile.
// Recomputes the R15J scenario rather than accepting caller-supplied duration.
import {previewOrdinaryDay} from '../banc-r15j-duree-calendrier/ordinary.mjs';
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

const ck=(x,m)=>{if(!x)throw Error(m)};
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
export function previewOrdinaryBudget({mode,ordinary,profile,planId}={}){
 ck(mode==='simulation'&&ordinary?.mode==='simulation'&&typeof planId==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(planId),'simulation-required');
 const r=previewOrdinaryDay(ordinary);
 const base={schema:'R15K-ordinary-budget-v1',status:'deferred',reason:r.reason,scenarioMinutes:r.scenario?.scenarioMinutes??null,forecast:null,phases:[],simulation:true,activePrescription:false,exerciseClearance:false,actualLoadEstimated:false,recoveryEstimated:false,conditionalOnCompliance:true,persisted:false,changeGrid:false};
 if(r.status!=='scenario-only')return base;
 const s=r.scenario,p=profile;
 ck(p?.source==='simulation-fixture'&&p.date===r.date&&p.environment===r.environment&&p.goal===r.goal&&p.candidate===s.candidate,'profile-not-bound');
 ck(int(p.rest,35,120)&&int(p.threshold,60,220)&&int(p.max,80,220)&&p.rest<p.threshold&&p.threshold<p.max,'invalid-cardiac-reference');
 // Ordinary easy-work pilot only. This guard is not a physiological safety threshold.
 ck(int(p.ceiling,p.rest+1,p.threshold-1),'ordinary-ceiling-invalid');
 const valid=b=>Array.isArray(b)&&b.length===2&&b.every(x=>int(x,p.rest,p.ceiling))&&b[0]<=b[1];
 ck(valid(p.edge)&&valid(p.main)&&p.edge[1]<=p.main[1],'invalid-phase-bands');
 ck(s.phases.length===3&&s.phases.every(x=>int(x.minutes,1,1440))&&s.phases.reduce((a,x)=>a+x.minutes,0)===s.scenarioMinutes,'phase-duration-conflict');
 const fraction=h=>(h-p.rest)/(p.max-p.rest);
 const phases=s.phases.map((q,i)=>{
  const band=i===1?p.main:p.edge;
  return {role:i===0?'warmup':i===1?'main':'cooldown',minutes:q.minutes,heartBand:[...band],ceiling:p.ceiling,targetLower:q.minutes*fraction(band[0]),targetUpper:q.minutes*fraction(band[1]),ceilingBudget:q.minutes*fraction(p.ceiling),cadenceTargetDerived:false};
 });
 const sum=k=>phases.reduce((a,q)=>a+q[k],0),upper=sum('ceilingBudget');
 return {...base,status:'scenario-only',reason:'conditional-budget-only',phases,targetLower:sum('targetLower'),targetUpper:sum('targetUpper'),forecast:{date:r.date,planId,source:'simulation-fixture',basis:'heart-reserve-equivalent-minutes-per-day',upper,intensity:'easy'},intensityClassification:'experimental-ordinary-easy-only'};
}
export function publicBudgetSummary(r){return {schema:r.schema,status:r.status,phases:r.phases.length,simulation:true,privateValuesExported:false,activePrescription:false}}
export function runTests(){
 const checks=[],test=(name,f)=>{try{checks.push({name,ok:f()===true})}catch(e){checks.push({name,ok:false,error:String(e.message)})}},reject=f=>{try{f();return false}catch{return true}};
 const make=(opts={})=>{const ordinary=fixture(opts),r=previewOrdinaryDay(ordinary);return {mode:'simulation',ordinary,planId:'ordinary-A',profile:{source:'simulation-fixture',date:r.date,environment:r.environment,goal:r.goal,candidate:r.scenario?.candidate??'endurance',rest:60,threshold:150,max:180,ceiling:135,edge:[90,105],main:[105,125]}}};
 const run=(a=make())=>previewOrdinaryBudget(a);
 test('durée route recalculée et plafond conditionnel',()=>{const r=run();return r.status==='scenario-only'&&r.scenarioMinutes===85&&Math.abs(r.forecast.upper-53.125)<1e-8});
 test('historique intérieur distinct',()=>run(make({kind:'indoor'})).scenarioMinutes===45);
 test('phases totalisent la durée et les budgets sont ordonnés',()=>{const r=run();return r.phases.reduce((s,p)=>s+p.minutes,0)===85&&r.targetLower<=r.targetUpper&&r.targetUpper<=r.forecast.upper});
 test('repos prioritaire, aucune charge envisagée',()=>run(make({heavy:true})).forecast===null);
 test('calendrier incomplet bloque le budget',()=>run(make({confirm:false})).forecast===null);
 test('séance déjà réalisée bloque le budget',()=>run(make({todayRide:true})).forecast===null);
 test('profil non lié à la date refusé',()=>{const a=make();a.profile.date='2026-12-17';return reject(()=>run(a))});
 test('profil autre environnement refusé',()=>{const a=make();a.profile.environment='indoor';return reject(()=>run(a))});
 test('plafond au seuil refusé pour scénario ordinaire',()=>{const a=make();a.profile.ceiling=a.profile.threshold;return reject(()=>run(a))});
 test('cible supérieure au plafond refusée',()=>{const a=make();a.profile.main=[120,140];return reject(()=>run(a))});
 test('référence cardiaque invalide refusée',()=>{const a=make();a.profile.max=140;return reject(()=>run(a))});
 test('aucune cible cadence ni estimation récupération inventée',()=>{const r=run();return !r.recoveryEstimated&&!r.actualLoadEstimated&&!r.activePrescription&&r.phases.every(p=>!p.cadenceTargetDerived)});
 test('sources intactes et résumé sans valeurs privées',()=>{const a=make(),s=JSON.stringify(a),r=run(a);return s===JSON.stringify(a)&&!JSON.stringify(publicBudgetSummary(r)).includes('heartBand')});
 test('mode réel refusé',()=>reject(()=>run({...make(),mode:'live'})));
 return {checks,passed:checks.filter(c=>c.ok).length,total:checks.length};
}
