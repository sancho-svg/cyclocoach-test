import {snapshot} from './delta.mjs';
import {qualifyDays} from '../banc-r10e-calendar/calendar.mjs';
import {inspectCollection} from '../banc-r10d-daily-history/reader.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,inspect} from '../banc-r9k-storage/store.mjs';
import {requireCollection} from '../banc-r9l-direct/reader.mjs';
import {sourceIdentity,buildContext} from '../banc-r9a-contexte/context.mjs';
import {dailyEntries,verifyDaily,publicDaily} from '../banc-r10d-daily-history/daily.mjs';
const check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function live(options){const seed=await readSeed(),db=await openDB();try{return {seed,col:requireCollection(seed,await inspect(db,seed,options))}}finally{db.close()}}
export async function inspectDelta(asOf,options={}){
 const active=options.active??(()=>true),{seed,col}=await live(options);check(active(),'Interruption');
 const raw=await inspectCollection(seed,col.files,options),ctx=buildContext(raw,raw.catalogSource,asOf);
 check(active()&&same(raw.catalogSource,col.head.catalog)&&raw.read.primary===col.catalog.manifest.activities.length&&ctx.readOnly&&Object.values(ctx.permissions).every(v=>v===false),'Source divergente');
 const d=dailyEntries(raw.privateDailyEntries,raw.privateDailyProfile,asOf);check(d.activities===raw.read.primary&&verifyDaily(d,raw),'Charge divergente');
 const after=await live(options);check(active()&&same(sourceIdentity(after.seed),sourceIdentity(seed))&&same(after.col.head,col.head),'Historique changé');
 const q=qualifyDays(d,col.head.catalog);const inventory=snapshot(col.catalog,asOf);check(inventory.activities===d.activities&&same(inventory.source,col.head.catalog),'Inventaire divergent');
 const report={schema:'R10G-calendar-delta-review-v1',dayInventoryVerified:true,overlapBasis:'UTC',simulatedReconciliationOnly:true,activities:d.activities,daysRepresented:q.rows.length,recordedUnconfirmed:q.rows.filter(x=>x.status==='recorded-unconfirmed').length,unknown:q.rows.filter(x=>x.status==='unknown').length,todayOpen:q.rows.filter(x=>x.status==='today-open').length,confirmedDays:q.confirmedDays,meansAvailable:[q.recent,q.medium,q.long].filter(x=>x.mean!==null).length,verified:true,readOnly:true,activeApplicationModified:false,activationAuthorized:false};
 const display=q.rows.map(x=>x.date+' — '+({unknown:'Données inconnues', 'recorded-unconfirmed':'Activité(s) enregistrée(s), journée non confirmée','today-open':'Journée en cours, non clôturable'}[x.status])).join('\n');
 return {report,display};
}