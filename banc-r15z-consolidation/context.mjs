// R15Z — preparatory review of local historical data, without fabricated reference cohorts.
// The actual local read does NOT execute an R15Y simulated prescription.
import {inspectExistingConfirmations,readOptionalExisting} from '../banc-r15u-lecture-reelle/reader.mjs';
import {review} from '../banc-r10o-local-confirmations/bridge.mjs';
import {assessCoverage} from '../banc-r15v-couverture/coverage.mjs';
import {reviewWellbeing} from '../banc-r14k-recuperation-journal/wellbeing.mjs';
import {reviewLoadEvidence} from '../banc-r14c-charge-ponderee/evidence.mjs';
import {adaptRestPlanning} from '../banc-r14z-calendrier-repos/rest.mjs';
import {REAL as WELLBEING_DB,readJournal,empty as emptyWellbeing} from '../banc-r10s-wellbeing-journal/journal.mjs';
import {REAL as AVAILABILITY_DB,readAvailability,emptyAvailability} from '../banc-r11n-disponibilites/availability.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function buildPreparatoryReview({calendar,journal,availability,now}={}){
 const date=localDay(now),v=review(calendar),coverage=assessCoverage({calendar,now});
 ck(typeof journal?.present==='boolean'&&typeof availability?.present==='boolean','invalid-local-context');
 ck(journal.present||same(journal.value,emptyWellbeing()),'missing-journal-with-values');
 ck(availability.present||same(availability.value,emptyAvailability()),'missing-availability-with-values');
 const wellbeing=reviewWellbeing({mode:'simulation',journal:journal.value,now});
 const load=reviewLoadEvidence({mode:'simulation',trend:v.t,feel:wellbeing.feel,now});
 const order=['stop-and-seek-medical-help','defer-intensity-review','review-before-intensity','insufficient-context','no-reported-alert'];
 const caution=[wellbeing.caution,load.caution].sort((a,b)=>order.indexOf(a)-order.indexOf(b))[0];
 const planning=adaptRestPlanning({mode:'simulation',state:{date,trend:v.t,report:{...v.report,contextVerified:true}},availability:availability.value,now,caution,loadEvidence:load});
 const missing=['reference-cohorts-not-qualified','appointment-history-not-connected','budget-history-not-connected','conditions-not-qualified'];
 // Never promote a candidate into a prescription; unfinished integration is explicit.
 const rows=planning.rows.map(r=>({...r,preparatorySlot:r.slot,slot:r.slot==='candidate'?'review-required':r.slot,decision:r.slot==='candidate'?'review-required':r.decision,requiresDayReview:true,candidate:null,minutes:null}));
 const today=rows.find(r=>r.today);ck(today,'today-missing');
 return {schema:'R15Z-preparatory-context-v1',date,coverage,wellbeing:{storePresent:journal.present,currentObservation:wellbeing.currentObservation,caution:wellbeing.caution},availabilityStorePresent:availability.present,confirmationStorePresent:calendar.confirmationStorePresent===true,load,caution,rows,todaySlot:today.slot,missing,confirmedDays:coverage.confirmedDays,unknownDays:coverage.unknownDays,provisionalOpportunities:planning.plannedSlots,activePrescription:false,exerciseClearance:false,recoveryEstimated:false,fitnessEstimated:false,modelExperimental:true,missingDaysImputed:false,persisted:false,privateValuesExported:false};
}
export async function inspectPreparatoryReview({explicit=false,active=()=>true,progress=()=>{}}={}){
 ck(explicit===true&&typeof navigator!=='undefined'&&!navigator.onLine&&active(),'explicit-offline-read-required');
 const now=Date.now(),guard=()=>active()&&!navigator.onLine&&localDay(Date.now())===localDay(now);
 const calendar=await inspectExistingConfirmations(now,{active:guard,progress});
 const journal=await readOptionalExisting(WELLBEING_DB,readJournal,emptyWellbeing);
 const availability=await readOptionalExisting(AVAILABILITY_DB,readAvailability,emptyAvailability);
 ck(guard(),'interrupted');
 // Verify the exact confirmation snapshot and the two small registers again.
 const again=await inspectExistingConfirmations(now,{active:guard,progress});
 const j2=await readOptionalExisting(WELLBEING_DB,readJournal,emptyWellbeing);
 const a2=await readOptionalExisting(AVAILABILITY_DB,readAvailability,emptyAvailability);
 ck(guard()&&same(calendar,again)&&same(journal,j2)&&same(availability,a2),'local-context-changed');
 const r=buildPreparatoryReview({calendar:again,journal:j2,availability:a2,now});
 ck(guard(),'interrupted');
 return {...r,localHistoryRead:true,originalFitReadOnly:true};
}
export function publicSummary(r){return {schema:r.schema,confirmedDays:r.confirmedDays,unknownDays:r.unknownDays,provisionalOpportunities:r.provisionalOpportunities,missingIntegrations:r.missing.length,localHistoryRead:r.localHistoryRead===true,privateValuesExported:false,activePrescription:false,recoveryEstimated:false}}
