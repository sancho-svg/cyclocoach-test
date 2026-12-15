import {localInventory} from './local.mjs';
import {qualifyDays} from '../banc-r10e-calendar/calendar.mjs';
import {inspectCollection} from '../banc-r10d-daily-history/reader.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,inspect} from '../banc-r9k-storage/store.mjs';
import {requireCollection} from '../banc-r9l-direct/reader.mjs';
import {sourceIdentity,buildContext} from '../banc-r9a-contexte/context.mjs';
import {dailyEntries,verifyDaily,publicDaily} from '../banc-r10d-daily-history/daily.mjs';
const check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function live(options){const seed=await readSeed(),db=await openDB();try{return {seed,col:requireCollection(seed,await inspect(db,seed,options))}}finally{db.close()}}
export async function inspectLocal(now,options={}){
 const asOf=new Date(now).toISOString().slice(0,10);
 const active=options.active??(()=>true),{seed,col}=await live(options);check(active(),'Interruption');
 const raw=await inspectCollection(seed,col.files,options),ctx=buildContext(raw,raw.catalogSource,asOf);
 check(active()&&same(raw.catalogSource,col.head.catalog)&&raw.read.primary===col.catalog.manifest.activities.length&&ctx.readOnly&&Object.values(ctx.permissions).every(v=>v===false),'Source divergente');
 const d=dailyEntries(raw.privateDailyEntries,raw.privateDailyProfile,asOf);check(d.activities===raw.read.primary&&verifyDaily(d,raw),'Charge divergente');
 const after=await live(options);check(active()&&same(sourceIdentity(after.seed),sourceIdentity(seed))&&same(after.col.head,col.head),'Historique changé');
 const inv=localInventory(col.catalog,now);check(inv.activities===d.activities,'Inventaire divergent');
 const report={schema:'R10H-local-calendar-review-v1',zone:inv.zone,activities:inv.activities,daysRepresented:inv.rows.length,recordedUnconfirmed:inv.rows.filter(x=>x.status==='recorded-unconfirmed').length,unknown:inv.rows.filter(x=>x.status==='unknown').length,todayOpen:1,shiftedStarts:inv.shiftedStarts,crossMidnightActivities:inv.crossMidnightActivities,confirmedDays:0,chargeAllocated:false,verified:true,readOnly:true,activeApplicationModified:false,activationAuthorized:false};
 const display=inv.rows.map(x=>x.date+' — '+(x.status==='today-open'?'Journée en cours':x.overlaps?x.starts+' début(s), '+x.overlaps+' activité(s) concernée(s) ; non confirmée':'Données inconnues')+(x.crossMidnight?' — chevauchement minuit, charge non ventilée':'')).join('\n');
 return {report,display};
}