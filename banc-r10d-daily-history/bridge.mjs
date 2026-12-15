import {inspectCollection} from './reader.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,inspect} from '../banc-r9k-storage/store.mjs';
import {requireCollection} from '../banc-r9l-direct/reader.mjs';
import {sourceIdentity,buildContext} from '../banc-r9a-contexte/context.mjs';
import {dailyEntries,verifyDaily,publicDaily} from './daily.mjs';
const check=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function live(options){const seed=await readSeed(),db=await openDB();try{return {seed,col:requireCollection(seed,await inspect(db,seed,options))}}finally{db.close()}}
export async function inspectDaily(asOf,options={}){
 const active=options.active??(()=>true),{seed,col}=await live(options);check(active(),'Interruption');
 const raw=await inspectCollection(seed,col.files,options),ctx=buildContext(raw,raw.catalogSource,asOf);
 check(active()&&same(raw.catalogSource,col.head.catalog)&&raw.read.primary===col.catalog.manifest.activities.length&&ctx.readOnly&&Object.values(ctx.permissions).every(v=>v===false),'Source divergente');
 const d=dailyEntries(raw.privateDailyEntries,raw.privateDailyProfile,asOf);check(d.activities===raw.read.primary&&verifyDaily(d,raw),'Charge divergente');
 const after=await live(options);check(active()&&same(sourceIdentity(after.seed),sourceIdentity(seed))&&same(after.col.head,col.head),'Historique changé');
 const report=publicDaily(d),fmt=x=>x===null?'indisponible':x.toFixed(2);
 const display=d.series.map(x=>x.date+' — '+(x.status==='unknown'?'Données inconnues (pas de repos déduit)':Object.entries(x.groups).map(([k,a])=>k+' : '+a.files+' séance(s), '+fmt(a.equivalentMinutes)+' min équiv. observées ; couverture '+fmt(a.coverage)+' %').join(' | '))).join('\n');
 return {report,display};
}