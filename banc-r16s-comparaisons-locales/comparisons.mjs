// R16S — descriptive paired cadence observations, read directly from the verified collection.
// No mixing of clock quality, no change of cadence grid, no causal or fitness inference.
import {inspectCollection} from '../banc-r10l-timer-audit/reader.mjs';
import {readSeed} from '../banc-r9m-import/import.mjs';
import {openDB,inspect} from '../banc-r9k-storage/store.mjs';
import {requireCollection} from '../banc-r9l-direct/reader.mjs';
import {sourceIdentity,buildContext} from '../banc-r9a-contexte/context.mjs';
import {policy} from '../banc-r8j-comparaisons/pairs.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),nn=x=>Number.isSafeInteger(x)&&x>=0;
const modes=['strict','provisional-interior','conditional-candidate'],slopes=['0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +'],bands=Array.from({length:12},(_,i)=>(60+5*i)+'–'+(64+5*i));
export function summarizePairs(pairSports,pairHistory){
 ck(pairHistory?.learningEligible===false&&pairHistory.gridChangeAuthorized===false&&pairHistory.optimalCadenceDetermined===false&&same(pairHistory.policy,policy),'pair-policy-divergent');
 const cohorts={};
 for(const resolution of ['coarse','fine']){
  const rows=pairSports?.[resolution];ck(Array.isArray(rows),'pair-rows-missing');
  const seen=new Set();cohorts[resolution]={};
  for(const mode of modes){
   const all=rows.filter(r=>r.mode===mode),declared=pairHistory[resolution]?.[mode];
   ck(declared&&declared.candidates===all.length&&declared.displayable===all.filter(r=>r.displayable).length,'pair-count-divergent');
   for(const r of all){
    const key=JSON.stringify([r.mode,r.slope,r.lower,r.higher,r.gradeCell,r.heartCell]);
    ck(!seen.has(key)&&slopes.includes(r.slope)&&bands.indexOf(r.lower)>=0&&bands[bands.indexOf(r.lower)+1]===r.higher&&nn(r.days)&&nn(r.rides)&&r.rides>=r.days&&r.displayable===(r.days>=policy.minDays),'pair-invalid');seen.add(key);
    ck(resolution==='coarse'?r.gradeCell===null&&r.heartCell===null:Number.isFinite(r.gradeCell)&&Number.isFinite(r.heartCell),'resolution-divergent');
    const metrics=[r.speedDelta,r.heartDelta,...(r.slope==='0 %'?[]:[r.vamDelta,r.ratioDelta])];
    ck(metrics.every(v=>r.displayable?Number.isFinite(v):v===null)&& (r.slope!=='0 %'||r.vamDelta===null&&r.ratioDelta===null),'pair-metrics-divergent');
   }
   cohorts[resolution][mode]={candidates:all.length,observations:all.filter(r=>r.displayable).map(r=>({slope:r.slope,lower:r.lower,higher:r.higher,gradeCell:r.gradeCell,heartCell:r.heartCell,days:r.days,speedDelta:r.speedDelta,vamDelta:r.vamDelta,heartDelta:r.heartDelta,ratioDelta:r.ratioDelta,speedSensitivity:r.speedSensitivity?.status??null,vamSensitivity:r.vamSensitivity?.status??null}))};
  }
  ck(seen.size===rows.length,'unknown-clock-mode');
 }
 return {schema:'R16S-descriptive-comparisons-v1',cohorts,minimumDates:policy.minDays,minimumSecondsPerDate:policy.minSeconds,minimumBlocksPerDate:policy.minBlocks,maximumHeartDifference:policy.maxHeartDifference,dayBasis:'UTC',descriptiveOnly:true,conditionsControlled:false,causalInference:false,standardizedReferencesQualified:false,gridChangeAuthorized:false,optimalCadenceDetermined:false,activePrescription:false,privateValuesExported:false};
}
export function fromVerifiedHistory(raw,collection,now){
 ck(same(raw.catalogSource,collection.head.catalog)&&raw.read.primary===collection.catalog.manifest.activities.length,'collection-divergent');
 const c=buildContext(raw,raw.catalogSource,new Date(now).toISOString().slice(0,10));
 ck(c.readOnly&&Object.values(c.permissions).every(v=>v===false),'context-unqualified');
 return {...summarizePairs(raw.pairSports,raw.pairHistory),activities:raw.read.primary,archiveIntegrityVerified:true};
}
async function stored(active){const seed=await readSeed(),db=await openDB();try{return {seed,col:requireCollection(seed,await inspect(db,seed,{active}))}}finally{db.close()}}
export async function inspectLocalComparisons({explicit=false,active=()=>true,progress=()=>{}}={}){
 ck(explicit===true&&typeof navigator!=='undefined'&&!navigator.onLine&&active(),'explicit-offline-required');
 const now=Date.now(),guard=()=>active()&&!navigator.onLine;
 const a=await stored(guard),raw=await inspectCollection(a.seed,a.col.files,{active:guard,progress});
 const r=fromVerifiedHistory(raw,a.col,now),b=await stored(guard);
 ck(guard()&&same(sourceIdentity(a.seed),sourceIdentity(b.seed))&&same(a.col.head,b.col.head),'collection-changed');
 return {...r,localHistoryRead:true};
}
export function publicSummary(r){return {schema:r.schema,activities:r.activities,cohorts:Object.fromEntries(['coarse','fine'].map(k=>[k,Object.fromEntries(modes.map(m=>[m,r.cohorts[k][m].observations.length]))])),localHistoryRead:r.localHistoryRead===true,archiveIntegrityVerified:r.archiveIntegrityVerified===true,standardizedReferencesQualified:false,gridChangeAuthorized:false,optimalCadenceDetermined:false,activePrescription:false,privateValuesExported:false}}
