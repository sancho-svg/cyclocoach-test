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

import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,snapshot} from '../banc-r9k-storage/store.mjs';

import {sourceIdentity,buildContext} from '../banc-r9a-contexte/context.mjs';
import {dailyEntries,verifyDaily,publicDaily} from '../banc-r10d-daily-history/daily.mjs';

import {inspectOnce} from '../banc-r16w-lecture-unique/reader.mjs';
import {verify,hash} from '../banc-r8f2-stockage/storage.mjs';
import {readOptionalExisting} from '../banc-r15u-lecture-reelle/reader.mjs';
import {REAL as WELLBEING_DB,readJournal,empty as emptyWellbeing} from '../banc-r10s-wellbeing-journal/journal.mjs';
import {REAL as AVAILABILITY_DB,readAvailability,emptyAvailability} from '../banc-r11n-disponibilites/availability.mjs';
import {inspectRegister} from '../banc-r16b-stockage-rendezvous/store.mjs';
import {buildPreparatoryReview} from '../banc-r15z-consolidation/context.mjs';
import {attachAppointmentContext} from '../banc-r16c-contexte-rendezvous/context.mjs';
import {dashboardModel} from '../banc-r16r-tableau-coach/model.mjs';
import {summarizePairs} from '../banc-r16s-comparaisons-locales/comparisons.mjs';
const check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function stamp(seed,s){
 const base=sourceIdentity(seed);
 check(seed.json instanceof Blob&&seed.zip instanceof Blob&&typeof seed.index==='string'&&s.head?.schema==='R9K-head-v1'&&s.files.length>0&&s.head.count===s.files.length&&same(s.head.base,base)&&s.files.every(f=>f instanceof Blob),'Source locale divergente');
 return {base:[...base],head:s.head,archiveSizes:[seed.json.size,seed.zip.size,seed.index.length],fileSizes:s.files.map(f=>f.size)};
}
export async function verifiedStamp(seed,s,{active=()=>true}={}){
 const basic=stamp(seed,s);check(active(),'Interruption');
 await verify(seed,{active});
 const fingerprints=[];
 for(const file of s.files){check(active(),'Interruption');fingerprints.push(await hash(await file.arrayBuffer()));}
 check(active(),'Interruption');
 return {...basic,fingerprints};
}
async function live(active){const seed=await readSeed(),db=await openDB();try{const s=await snapshot(db);return {seed,s,stamp:await verifiedStamp(seed,s,{active})}}finally{db.close()}}
async function registers(){
 const read=await readOptionalExisting(CALENDAR_DB,readLedger,emptyLedger);
 const journal=await readOptionalExisting(WELLBEING_DB,readJournal,emptyWellbeing);
 const availability=await readOptionalExisting(AVAILABILITY_DB,readAvailability,emptyAvailability);
 const appointment=await inspectRegister();return {read,journal,availability,appointment};
}
function calendarFrom(raw,catalog,read,now,active){
 const asOf=new Date(now).toISOString().slice(0,10),ctx=buildContext(raw,raw.catalogSource,asOf);
 check(active()&&same(raw.catalogSource,catalog.source)&&raw.read.primary===catalog.manifest.activities.length&&ctx.readOnly&&Object.values(ctx.permissions).every(v=>v===false),'Source divergente');
 const d=dailyEntries(raw.privateDailyEntries,raw.privateDailyProfile,asOf);check(d.activities===raw.read.primary&&verifyDaily(d,raw),'Charge divergente');
 const col={catalog};
 const inv=localInventory(col.catalog,now);check(inv.activities===d.activities,'Inventaire divergent');
 const q=summarizeCoverage(raw.privateLocalEntries,inv,raw.privateDailyProfile);
 const b=loadBounds(q,raw.privateDailyProfile);
 const all=summarizeAudit(raw.privateLocalEntries.map(e=>e.technical));
 const dateSet=new Set(inv.rows.map(r=>r.date)),recent=summarizeAudit(raw.privateLocalEntries.filter(e=>e.timer.days.some(d=>dateSet.has(d.date))).map(e=>e.technical));
 check(all.activities===q.activities&&Object.values(all.modes).reduce((s,n)=>s+n,0)===q.activities,'Inventaire technique divergent');
 const c=conditionalBounds(q,raw.privateDailyProfile);

 const snapshot=dayInventory(col.catalog,now),ledger=read.value;
 check(active(),'Interruption');return {c,inv,snapshot,ledger,activities:q.activities,confirmationStorePresent:read.present};
}
export function createSession(){
 let cached=null,epoch=0,passes=0,busy=false;
 const clear=()=>{epoch++;cached=null};
 async function run({explicit=false,active=()=>true,progress=()=>{},refresh=false}={}){
  check(explicit===true&&typeof navigator!=='undefined'&&!navigator.onLine&&active()&&!busy,'Lecture locale hors connexion requise');
  const now=Date.now(),token=epoch,guard=()=>active()&&!navigator.onLine&&localDay(Date.now())===localDay(now)&&token===epoch;
  busy=true;
  try{
   const first=await live(guard),before=await registers();check(guard(),'Interruption');
   let data=cached,reused=!refresh&&data!==null&&data.day===localDay(now)&&same(data.stamp,first.stamp);
   if(!reused){
    cached=null;
    const raw=await inspectOnce(first.seed,first.s.files,{active:guard,progress});
    check(guard()&&same(raw.catalogSource,first.s.head.catalog)&&same(raw.verifiedCatalog.rows.map(r=>r.id),first.stamp.fingerprints),'Catalogue divergent');
    passes++;
    data={stamp:first.stamp,day:localDay(now),raw};
   }
   const raw=data.raw,calendar=calendarFrom(raw,raw.verifiedCatalog,before.read,now,guard);
   const context=buildPreparatoryReview({calendar,journal:before.journal,availability:before.availability,now});
   const coach=attachAppointmentContext(context,before.appointment,now),model=dashboardModel({...coach,localHistoryRead:true},now);
   const comparisons={...summarizePairs(raw.pairSports,raw.pairHistory),activities:raw.read.primary,archiveIntegrityVerified:true,localHistoryRead:true};
   // The existing application stores immutable originals and append-only collection heads.
   // Recheck actual archive bytes, FIT fingerprints, and all small registers.
   // This is a byte-integrity pass, not a second full analytical parse.
   const after=await live(guard),last=await registers();
   check(guard()&&same(first.stamp,after.stamp)&&same(before,last),'Contexte local changé');
   cached=data;
   return {model,comparisons,fullAnalyses:passes,reused,sourceChanged:false,activePrescription:false,privateValuesExported:false};
  }catch(e){cached=null;throw e}finally{busy=false}
 }
 return {run,clear};
}
export function diagnostic(r){return {schema:'R16Y-integrite-reutilisation-v1',originalFingerprintsRechecked:true,status:'read-success',fullAnalyses:r.fullAnalyses,reused:r.reused,activities:r.comparisons.activities,localHistoryRead:true,activePrescription:false,privateValuesExported:false,networkAtEnd:false}}
