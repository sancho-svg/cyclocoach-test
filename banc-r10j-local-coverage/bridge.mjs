import {summarizeCoverage} from './coverage.mjs';
import {localInventory} from '../banc-r10h-local-calendar/local.mjs';
import {qualifyDays} from '../banc-r10e-calendar/calendar.mjs';
import {inspectCollection} from './reader.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,inspect} from '../banc-r9k-storage/store.mjs';
import {requireCollection} from '../banc-r9l-direct/reader.mjs';
import {sourceIdentity,buildContext} from '../banc-r9a-contexte/context.mjs';
import {dailyEntries,verifyDaily,publicDaily} from '../banc-r10d-daily-history/daily.mjs';
const check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function live(options){const seed=await readSeed(),db=await openDB();try{return {seed,col:requireCollection(seed,await inspect(db,seed,options))}}finally{db.close()}}
export async function inspectCoverage(now,options={}){
 const asOf=new Date(now).toISOString().slice(0,10);
 const active=options.active??(()=>true),{seed,col}=await live(options);check(active(),'Interruption');
 const raw=await inspectCollection(seed,col.files,options),ctx=buildContext(raw,raw.catalogSource,asOf);
 check(active()&&same(raw.catalogSource,col.head.catalog)&&raw.read.primary===col.catalog.manifest.activities.length&&ctx.readOnly&&Object.values(ctx.permissions).every(v=>v===false),'Source divergente');
 const d=dailyEntries(raw.privateDailyEntries,raw.privateDailyProfile,asOf);check(d.activities===raw.read.primary&&verifyDaily(d,raw),'Charge divergente');
 const after=await live(options);check(active()&&same(sourceIdentity(after.seed),sourceIdentity(seed))&&same(after.col.head,col.head),'Historique changé');
 const inv=localInventory(col.catalog,now);check(inv.activities===d.activities,'Inventaire divergent');
 const q=summarizeCoverage(raw.privateLocalEntries,inv,raw.privateDailyProfile);
 const report={schema:'R10J-local-coverage-review-v1',zone:q.zone,activities:q.activities,daysRepresented:q.rows.length,exactTimerSessions:q.exactSessions,unknownTimerSessions:q.unknownSessions,daysWithKnownTimer:q.rows.filter(x=>x.timerKnown).length,daysIntegralStrict:q.rows.filter(x=>x.integralStrict).length,daysWithQualifiedLoad:q.rows.filter(x=>Object.values(x.coverageGroups).some(g=>g.qualifiedSeconds>0)).length,confirmedDays:0,observedOnly:true,partitionConserved:true,verified:true,readOnly:true,activeApplicationModified:false,activationAuthorized:false};
 const display=q.rows.map(x=>x.date+' — '+(x.sessionsSeen?Object.entries(x.coverageGroups).map(([k,g])=>k+' : '+(g.coverage===null?'couverture indisponible':g.coverage.toFixed(2)+' %')+' ; '+(g.equivalentMinutes===null?'charge indisponible':g.equivalentMinutes.toFixed(2)+' min équiv. observées')).join(' | '):'Aucune séance connue ; repos non présumé')).join('\n');
 return {report,display};
}