import {loadBounds} from './bounds.mjs';
import {summarizeCoverage} from '../banc-r10j-local-coverage/coverage.mjs';
import {localInventory} from '../banc-r10h-local-calendar/local.mjs';
import {qualifyDays} from '../banc-r10e-calendar/calendar.mjs';
import {inspectCollection} from '../banc-r10j-local-coverage/reader.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,inspect} from '../banc-r9k-storage/store.mjs';
import {requireCollection} from '../banc-r9l-direct/reader.mjs';
import {sourceIdentity,buildContext} from '../banc-r9a-contexte/context.mjs';
import {dailyEntries,verifyDaily,publicDaily} from '../banc-r10d-daily-history/daily.mjs';
const check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function live(options){const seed=await readSeed(),db=await openDB();try{return {seed,col:requireCollection(seed,await inspect(db,seed,options))}}finally{db.close()}}
export async function inspectBounds(now,options={}){
 const asOf=new Date(now).toISOString().slice(0,10);
 const active=options.active??(()=>true),{seed,col}=await live(options);check(active(),'Interruption');
 const raw=await inspectCollection(seed,col.files,options),ctx=buildContext(raw,raw.catalogSource,asOf);
 check(active()&&same(raw.catalogSource,col.head.catalog)&&raw.read.primary===col.catalog.manifest.activities.length&&ctx.readOnly&&Object.values(ctx.permissions).every(v=>v===false),'Source divergente');
 const d=dailyEntries(raw.privateDailyEntries,raw.privateDailyProfile,asOf);check(d.activities===raw.read.primary&&verifyDaily(d,raw),'Charge divergente');
 const after=await live(options);check(active()&&same(sourceIdentity(after.seed),sourceIdentity(seed))&&same(after.col.head,col.head),'Historique changé');
 const inv=localInventory(col.catalog,now);check(inv.activities===d.activities,'Inventaire divergent');
 const q=summarizeCoverage(raw.privateLocalEntries,inv,raw.privateDailyProfile);
 const b=loadBounds(q,raw.privateDailyProfile);
 const report={schema:'R10K-load-bounds-review-v1',activities:q.activities,daysRepresented:b.rows.length,recordedDays:b.rows.filter(x=>x.recordedSessions>0).length,finiteBoundDays:b.rows.filter(x=>x.recordedSessions>0&&x.upper!==null).length,strictEvidenceDays:b.rows.filter(x=>x.strictSeconds>0).length,exactBoundDays:b.rows.filter(x=>x.recordedSessions>0&&x.upper!==null&&x.width===0).length,confirmedDays:0,completeDailyMeanAvailable:false,imputed:false,statisticalConfidenceInterval:false,verified:true,readOnly:true,activeApplicationModified:false,activationAuthorized:false};
 const fmt=x=>x===null?'indisponible':x.toFixed(2);
 const display=['Bornes mathématiques du modèle borné, uniquement pour les activités enregistrées. Pas une mesure de fatigue ni un intervalle de confiance statistique.',...b.rows.map(x=>x.date+' — '+(x.recordedSessions?fmt(x.lower)+' à '+fmt(x.upper)+' min équiv. (modèle borné), calendrier non confirmé':'Aucune activité connue ; repos non présumé')),'Fenêtres clôturées :',...b.windows.map(w=>w.days+' jours : '+fmt(w.recordedLower)+' à '+fmt(w.recordedUpper)+' min équiv. des séances enregistrées ; moyenne quotidienne complète indisponible')].join('\n');
 return {report,display};
}