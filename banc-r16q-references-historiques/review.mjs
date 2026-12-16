// R16Q — read-only eligibility of archived fixture results for historical display.
// An internally consistent fixture is not a real measurement, current FTP, or exercise clearance.
import {reviewOriginals} from '../banc-r16o-controle-originaux/originals.mjs';
import {reviewRecordedRegister} from '../banc-r16m-cycle-integre/pipeline.mjs';
import {reviewRegister} from '../banc-r16a-registre-rendezvous/register.mjs';
import {sixMonthsAfter} from '../banc-r14a-rendez-vous/appointments.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function reviewHistoricalReferences({mode,register,declarations,now,resolveOriginal,active=()=>true}={}){
 ck(mode==='simulation'&&Number.isSafeInteger(now)&&now>=0&&active(),'simulation-required');
 const snapshot=structuredClone(register),declaredSnapshot=structuredClone(declarations);
 const lifecycle=reviewRecordedRegister(snapshot),declaration=reviewRegister(declaredSnapshot,now);
 ck(lifecycle.lastTime<=now,'future-history');
 const audit=await reviewOriginals({mode,register:snapshot,resolveOriginal,active});
 const rows=lifecycle.attempts.filter(x=>x.kind==='ftp-review').map(a=>{
  const original=audit.rows.find(r=>r.planId===a.planId);ck(original,'missing-original-review');
  const date=lifecycle.ledger.months.find(r=>r.month===a.month)?.date;ck(date&&date<=localDay(now),'missing-attempt-date');
  const usable=a.state==='completed'&&original.status==='original-matches-recorded-messages';
  return {date,method:a.method,state:a.state,originalStatus:original.status,historicalFixtureOnly:usable,
    ftpEstimateWatts:usable&&a.method==='power-20'?a.ftpWatts:null,
    roadReference:usable&&a.method==='road-reference'?structuredClone(a.reference):null};
 });
 // Latest completed attempt is never silently replaced by an older result if its original is absent.
 const latest=rows.filter(r=>r.state==='completed').at(-1)??null;
 const historical=latest?.historicalFixtureOnly===true?latest:null;
 const last=lifecycle.ledger.lastAssessment;
 ck(!last&&!latest||last?.date===latest?.date,'assessment-history-divergent');
 const reviewDate=historical?sixMonthsAfter(historical.date):null;
 ck(active()&&same(register,snapshot)&&same(declarations,declaredSnapshot),'context-changed');
 return {schema:'R16Q-historical-reference-review-v1',rows,latestCompleted:latest,historicalFixtureReference:historical,
   historicalFixtureReviewDate:reviewDate,fixtureReviewDue:reviewDate===null?null:localDay(now)>=reviewDate,
   recordedReviewDate:last?sixMonthsAfter(last.date):null,reviewDateRequiresRequalification:!!last&&!historical,
   declaredReference:declaration.declared,declaredIndicativeReviewDate:declaration.declaredReviewDate,
   declarationOverridesAssessment:false,currentFTP:null,currentThreshold:null,realAssessmentVerified:false,
   activePrescription:false,exerciseClearance:false,externalSettingsChanged:false,historyModified:false,simulation:true};
}
export function publicSummary(r){return {schema:r.schema,attempts:r.rows.length,historicalFixtureReferenceAvailable:!!r.historicalFixtureReference,
 reviewDateRequiresRequalification:r.reviewDateRequiresRequalification,declaredReferenceAvailable:!!r.declaredReference,
 realAssessmentVerified:false,activePrescription:false,externalSettingsChanged:false,historyModified:false,privateValuesExported:false,simulation:true}}
