import {conditionalBounds} from './conditional.mjs';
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
export async function inspectConditional(now,options={}){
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
 const report={schema:'R10M-conditional-load-review-v1',activities:q.activities,daysRepresented:c.rows.length,recordedDays:c.rows.filter(r=>r.recordedSessions>0).length,strictEvidenceDays:b.rows.filter(r=>r.strictSeconds>0).length,conditionalEvidenceDays:c.rows.filter(r=>r.conditionalSeconds>0).length,narrowerDays:c.rows.filter(r=>r.narrower).length,coverage99Days:c.rows.filter(r=>r.coverage!==null&&r.coverage>=.99).length,finiteBoundDays:c.rows.filter(r=>r.upper!==null).length,confirmedDays:0,strictUnchanged:true,imputed:false,modelConditional:true,verified:true,readOnly:true,activeApplicationModified:false,activationAuthorized:false};
 const fmt=x=>x===null?'indisponible':x.toFixed(2);
 const display=['Scénario exploratoire : les modèles temporels intérieurs existants sont supposés valides. Aucune promotion en mode strict. Uniquement les séances enregistrées.',...c.rows.map(r=>r.date+' — '+(r.recordedSessions?'strict : '+fmt(r.strictLower)+' à '+fmt(r.strictUpper)+' ; conditionnel : '+fmt(r.lower)+' à '+fmt(r.upper)+' min équiv. ; couverture '+fmt(r.coverage===null?null:r.coverage*100)+' %':'Activité inconnue ; repos non présumé')),'Fenêtres clôturées :',...c.windows.map(w=>w.days+' jours : '+fmt(w.lower)+' à '+fmt(w.upper)+' min équiv. conditionnelles ; moyenne complète indisponible')].join('\n');
 return {report,display};
}