import {summarizeAudit} from './audit.mjs';
import {loadBounds} from '../banc-r10k-load-bounds/bounds.mjs';
import {summarizeCoverage} from '../banc-r10j-local-coverage/coverage.mjs';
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
export async function inspectAudit(now,options={}){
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
 const report={schema:'R10L-timer-audit-review-v1',activities:q.activities,daysRepresented:b.rows.length,recordedDays:b.rows.filter(x=>x.recordedSessions>0).length,strictEvidenceDays:b.rows.filter(x=>x.strictSeconds>0).length,all,recent,verified:true,readOnly:true,activeApplicationModified:false,activationAuthorized:false};
 const display='Audit technique agrégé — historique complet et séances chevauchant les 43 jours. Aucun changement de qualification.\n'+JSON.stringify({all,recent},null,2);
 return {report,display};
}