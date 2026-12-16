import {dayInventory,reconcile,openLedger,readLedger,writeLedger,emptyLedger} from './ledger.mjs';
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
export async function inspectConfirmations(now,options={}){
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

 const snapshot=dayInventory(col.catalog,now);let ledger,db;try{db=await openLedger(undefined,{create:options.existingLedgerOnly!==true});ledger=await readLedger(db)}catch(e){if(options.existingLedgerOnly===true&&e.message==='Base de confirmations absente')ledger=emptyLedger();else throw e}finally{db?.close()}
 check(active(),'Interruption');return {c,inv,snapshot,ledger,activities:q.activities};
}
export function review(state){
 const rec=reconcile(state.ledger,state.snapshot),t=localTrends(state.c,state.inv,state.snapshot.source,rec.proof);
 const report={schema:'R10O-local-confirmations-review-v1',activities:state.activities,daysRepresented:t.rows.length,confirmedDays:t.confirmedDays,staleDays:rec.stale.length,recordedDays:t.rows.filter(r=>r.recordedSessions>0).length,completeMeansAvailable:Object.values(t.periods).filter(p=>p.meanLower!==null&&p.meanUpper!==null).length,comparison21Available:t.comparison21.direction!=='unknown',comparison35Available:t.comparison35.direction!=='unknown',pilotLedgerRevision:state.ledger.revision,cyclingOnly:true,modelConditional:true,imputed:false,verified:true,historyReadOnly:true,activeApplicationModified:false,activationAuthorized:false};
 const fmt=x=>x===null?'indisponible':x.toFixed(2);
 const display=['Charges cyclistes uniquement, scénario conditionnel. Pas de score de fatigue.',...Object.values(t.periods).map(p=>p.days+' jours : '+p.confirmedDays+' confirmés ; moyenne quotidienne '+fmt(p.meanLower)+' à '+fmt(p.meanUpper)+' min équiv.'),'Évolution conditionnelle 7 jours / 35 précédents : '+({higher:'hausse',lower:'baisse',equal:'égale',overlap:'indéterminée (intervalles chevauchants)',unknown:'indisponible'}[t.comparison35.direction])].join('\n');
 return {rec,t,report,display};
}
export async function saveConfirmation(state,dates,options={}){
 const active=options.active??(()=>true),now=Date.now(),{col}=await live(options);
 check(active()&&localDay(now)===state.snapshot.asOf&&same(col.head.catalog,state.snapshot.source),'Historique ou date changé : relire avant confirmation');
 const snapshot=dayInventory(col.catalog,now);check(same(snapshot,state.snapshot),'Inventaire changé');
 const db=await openLedger();let ledger;try{ledger=await writeLedger(db,snapshot,{expectedRevision:state.ledger.revision,source:snapshot.source,asOf:snapshot.asOf,attestation:'all-cycling-sessions-recorded-in-local-days',dates},{active})}finally{db.close()}
 return {...state,ledger};
}