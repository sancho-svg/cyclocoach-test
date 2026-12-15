import {localTrends} from './trends.mjs';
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
export async function inspectTrends(now,options={}){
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
 const trend=localTrends(c,inv,col.head.catalog);
 const report={schema:'R10N-local-trends-review-v1',activities:q.activities,daysRepresented:trend.rows.length,recordedDays:trend.rows.filter(r=>r.recordedSessions>0).length,confirmedDays:trend.confirmedDays,unknownClosedDays:trend.rows.slice(0,42).filter(r=>r.status==='unknown').length,recordedUnconfirmedClosedDays:trend.rows.slice(0,42).filter(r=>r.status==='recorded-unconfirmed').length,completeMeansAvailable:Object.values(trend.periods).filter(p=>p.meanLower!==null&&p.meanUpper!==null).length,comparison21Available:trend.comparison21.direction!=='unknown',comparison35Available:trend.comparison35.direction!=='unknown',cyclingOnly:true,modelConditional:true,imputed:false,verified:true,readOnly:true,activeApplicationModified:false,activationAuthorized:false};
 const fmt=x=>x===null?'indisponible':x.toFixed(2);
 const display=['Calendrier Europe/Paris. Aucune confirmation réelle enregistrée. Les jours sans FIT restent inconnus. Les sous-totaux ne couvrent que les séances enregistrées et ne constituent pas une mesure de fatigue.',...trend.rows.map(r=>r.date+' — '+(r.status==='today-open'?'journée en cours':r.status==='unknown'?'aucune séance connue ; repos non présumé':'séance(s) connue(s), journée non confirmée')),...Object.entries(trend.periods).map(([k,p])=>p.days+' jours ('+k+') : '+p.recordedDays+' jours avec séance ; '+fmt(p.recordedLower)+' à '+fmt(p.recordedUpper)+' min équiv. enregistrées ; moyenne complète indisponible')].join('\n');
 return {report,display};
}