// R15U — isolated read-only path; historical banks and their cache hashes are unchanged.
import {dayInventory,readLedger,emptyLedger,REAL as CALENDAR_DB} from '../banc-r10o-local-confirmations/ledger.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {localTrends} from '../banc-r10n-local-trends/trends.mjs';
import {conditionalBounds} from '../banc-r10m-conditional-load/conditional.mjs';
import {summarizeAudit} from '../banc-r10l-timer-audit/audit.mjs';
import {loadBounds} from '../banc-r10k-load-bounds/bounds.mjs';
import {summarizeCoverage} from '../banc-r10j-local-coverage/coverage.mjs';
import {localInventory} from '../banc-r10h-local-calendar/local.mjs';
import {qualifyDays} from '../banc-r10e-calendar/calendar.mjs';
import {inspectCollection} from '../banc-r10l-timer-audit/reader.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,inspect} from '../banc-r9k-storage/store.mjs';
import {requireCollection} from '../banc-r9l-direct/reader.mjs';
import {sourceIdentity,buildContext} from '../banc-r9a-contexte/context.mjs';
import {dailyEntries,verifyDaily,publicDaily} from '../banc-r10d-daily-history/daily.mjs';
const check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function live(options){const seed=await readSeed(),db=await openDB();try{return {seed,col:requireCollection(seed,await inspect(db,seed,options))}}finally{db.close()}}
export async function inspectExistingConfirmations(now,options={}){
 const asOf=new Date(now).toISOString().slice(0,10);
 const active=options.active??(()=>true),{seed,col}=await live(options);check(active(),'Interruption');
 const raw=await inspectCollection(seed,col.files,options),ctx=buildContext(raw,raw.catalogSource,asOf);
 check(active()&&same(raw.catalogSource,col.head.catalog)&&raw.read.primary===col.catalog.manifest.activities.length&&ctx.readOnly&&Object.values(ctx.permissions).every(v=>v===false),'Source divergente');
 const d=dailyEntries(raw.privateDailyEntries,raw.privateDailyProfile,asOf);check(d.activities===raw.read.primary&&verifyDaily(d,raw),'Charge divergente');
 const after=await live(options);check(active()&&same(sourceIdentity(after.seed),sourceIdentity(seed))&&same(after.col.head,col.head),'Historique changé');
 const inv=localInventory(col.catalog,now);check(inv.activities===d.activities,'Inventaire divergent');
 const q=summarizeCoverage(raw.privateLocalEntries,inv,raw.privateDailyProfile);
 const b=loadBounds(q,raw.privateDailyProfile);
 const all=summarizeAudit(raw.privateLocalEntries.map(e=>e.technical));
 const dateSet=new Set(inv.rows.map(r=>r.date)),recent=summarizeAudit(raw.privateLocalEntries.filter(e=>e.timer.days.some(d=>dateSet.has(d.date))).map(e=>e.technical));
 check(all.activities===q.activities&&Object.values(all.modes).reduce((s,n)=>s+n,0)===q.activities,'Inventaire technique divergent');
 const c=conditionalBounds(q,raw.privateDailyProfile);

 const snapshot=dayInventory(col.catalog,now),read=await readOptionalExisting(CALENDAR_DB,readLedger,emptyLedger),ledger=read.value;
 check(active(),'Interruption');return {c,inv,snapshot,ledger,activities:q.activities,confirmationStorePresent:read.present};
}

import {review} from '../banc-r10o-local-confirmations/bridge.mjs';
import {recordedReference} from '../banc-r15h-reference-enregistree/reference.mjs';
import {durationReference} from '../banc-r11i-durees/duration.mjs';
import {REAL as WELLBEING_DB,readJournal,empty as emptyWellbeing} from '../banc-r10s-wellbeing-journal/journal.mjs';
import {REAL as AVAILABILITY_DB,readAvailability,emptyAvailability,availabilityView} from '../banc-r11n-disponibilites/availability.mjs';
import {reviewWellbeing} from '../banc-r14k-recuperation-journal/wellbeing.mjs';
const approvedName=n=>[CALENDAR_DB,WELLBEING_DB,AVAILABILITY_DB].includes(n)||typeof n==='string'&&/^cyclocoach-r15u-fixture-[A-Za-z0-9_-]{1,60}$/.test(n);
export async function readOptionalExisting(name,read,empty){
 check(approvedName(name),'Base interdite');
 const db=await new Promise((ok,no)=>{const r=indexedDB.open(name,1);let absent=false,failed=false;
  r.onupgradeneeded=e=>{absent=e.oldVersion===0;failed=true;try{r.transaction.abort()}catch{}};
  r.onerror=()=>{if(absent)ok(null);else no(Error('Lecture de la base refusée'))};
  r.onblocked=()=>{failed=true;no(Error('Base occupée'))};
  r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();ok(r.result)};
 });
 if(db===null)return {present:false,value:empty()};
 try{return {present:true,value:await read(db)}}finally{db.close()}
}
export function summarizeHistory({calendar,journal,availability,now}={}){
 const v=review(calendar),load=recordedReference({conditional:calendar.c,inventory:calendar.inv,source:calendar.snapshot.source}),duration=durationReference(calendar.snapshot,calendar.inv,v.rec.valid,now);
 check(calendar.snapshot.asOf===localDay(now),'Date divergente');
 const wellbeing=reviewWellbeing({mode:'simulation',journal:journal.value,now});
 return {schema:'R15U-historical-context-v1',date:localDay(now),activities:v.report.activities,confirmedDays:v.report.confirmedDays,staleDays:v.report.staleDays,recordedLoad:load,duration,wellbeing:{storePresent:journal.present,currentObservation:wellbeing.currentObservation,recentReportedDays:wellbeing.recent.reportedDays,caution:wellbeing.caution},availability:{storePresent:availability.present,view:availabilityView(availability.value,now)},confirmationStorePresent:calendar.confirmationStorePresent===true,activePrescription:false,recoveryEstimated:false,fitnessEstimated:false,observedDataOnly:true,persisted:false,privateValuesExported:false};
}
export async function inspectLocalHistory({explicit=false,active=()=>true,progress=()=>{}}={}){
 check(explicit===true&&typeof navigator!=='undefined'&&navigator.onLine===false&&active(),'Lecture locale hors connexion requise');
 const now=Date.now(),guard=()=>active()&&navigator.onLine===false&&localDay(Date.now())===localDay(now);
 const calendar=await inspectExistingConfirmations(now,{active:guard,progress});
 check(guard(),'Lecture interrompue');
 const journal=await readOptionalExisting(WELLBEING_DB,readJournal,emptyWellbeing),availability=await readOptionalExisting(AVAILABILITY_DB,readAvailability,emptyAvailability);
 check(guard(),'Lecture interrompue');
 const result=summarizeHistory({calendar,journal,availability,now});
 check(guard(),'Lecture interrompue');
 return {...result,localHistoryRead:true,originalFitReadOnly:true,modelExperimental:true,networkRequiredForCalculation:false};
}
export function publicSummary(r){return {schema:r.schema,activities:r.activities,confirmedDays:r.confirmedDays,staleDays:r.staleDays,confirmationStorePresent:r.confirmationStorePresent,wellbeingStorePresent:r.wellbeing.storePresent,availabilityStorePresent:r.availability.storePresent,loadWindows:Object.keys(r.recordedLoad.windows).length,durationWindows:r.duration.windows.length,localHistoryRead:r.localHistoryRead===true,privateValuesExported:false,activePrescription:false,recoveryEstimated:false}}
