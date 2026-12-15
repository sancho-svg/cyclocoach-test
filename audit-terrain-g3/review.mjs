// G3 : lecture locale, adaptation explicite des champs communs G2, aucune mutation.
import {reviewTerrain,JSON_LIMIT,FIT_LIMIT} from '../audit-terrain-g2/review.mjs';
import {cadenceReport,runStatusTests} from '../terrain-guide-g3/status.mjs';
const check=(v,m)=>{if(!v)throw Error(m)};
const names=['gatt-unlinked','measured','no-recent-crank','packet-stale','invalid','waiting'];
const ratio=(a,b)=>b?Math.round(a/b*10000)/100:null;
function moving(r){return r.classification==='moving'&&Number.isFinite(r.ageMs)&&r.ageMs>=0&&r.ageMs<=4000&&Number.isFinite(r.nativeKmh)&&r.nativeKmh>=5.4&&r.nativeKmh<=90&&Number.isFinite(r.accuracy)&&r.accuracy>0&&r.accuracy<=15}
function sameCounts(a,b){return !!a&&Object.keys(a).sort().join('|')===Object.keys(b).sort().join('|')&&Object.keys(b).every(k=>a[k]===b[k])}
export function inspectCadence(d){
 check(d?.version==='Terrain-guide-G3'&&d.cache?.ok===true&&d.cache.passed===8&&d.cache.total===8,'Diagnostic G3 ou cache invalide');
 const tests=runStatusTests(),r=d.statusTests;
 check(r?.passed===tests.total&&r.total===tests.total&&Array.isArray(r.checks)&&r.checks.length===tests.total&&tests.checks.every((t,i)=>r.checks[i]?.name===t.name&&r.checks[i]?.ok===true),'Témoins de logique G3 non conformes');
 check(Array.isArray(d.rows)&&d.rows.length<=5401,'Relevés invalides');
 const qualified=Object.fromEntries(names.map(k=>[k,0]));
 for(const r of d.rows){
  check(r&&names.includes(r.cadenceState)&&typeof r.cadenceLinked==='boolean'&&typeof r.cadenceValid==='boolean','État de cadence inconnu');
  check(r.cadenceLinked===(r.cadenceState!=='gatt-unlinked')&&r.cadenceValid===(r.cadenceState==='measured'),'État et indicateurs de cadence divergents');
  check(r.cadenceValid?Number.isFinite(r.cadenceRpm)&&r.cadenceRpm>=15&&r.cadenceRpm<=220:r.cadenceRpm===null,'Cadence incohérente');
  if(moving(r))qualified[r.cadenceState]++;
 }
 const actual=cadenceReport(d.rows),declared=d.ble?.cadenceStatus;
 check(declared&&['rows','missingRows','firstMeasuredSecond','coastingProven','secondsAreSampleSlots'].every(k=>declared[k]===actual[k])&&sameCounts(declared.counts,actual.counts),'Résumé de cadence divergent');
 const observedMoving=Object.values(qualified).reduce((a,b)=>a+b,0);
 return {allObserved:actual,qualifiedMoving:qualified,observedMoving,measuredPctMoving:ratio(qualified.measured,observedMoving),gattUnlinkedPctMoving:ratio(qualified['gatt-unlinked'],observedMoving),coastingProven:false,physicalSensorFaultInferred:false};
}
export async function reviewG3(json,fitBytes=null,{active=()=>true}={}){
 check(typeof json==='string'&&json.length<=JSON_LIMIT&&active(),'Diagnostic ou lecture invalide');
 const original=JSON.parse(json),cadence=inspectCadence(original);
 // Only common structure projected for the previously tested validator. Original remains unchanged.
 // The original G3 manifest and all new status tests were checked above, not treated as actual G2 evidence.
 const projected={...original,version:'Terrain-guide-G2',cache:{ok:true,passed:7,total:7}};
 const reused=await reviewTerrain(JSON.stringify(projected),fitBytes,{active});
 check(active(),'Lecture interrompue');
 check(reused.g2.gps.moving===cadence.observedMoving,'Mouvement qualifié divergent');
 const {g2,...result}=reused,{schema:ignored,...common}=g2;
 return {...result,schema:'G3-combined-review-v1',sourceVersion:original.version,common,cadence,commonValidatorReused:true,sourceCache:{...original.cache},physicalSynchronizationProven:false,duraProtocolVerified:false,associationAuthorized:false,learningEligible:false,persisted:false};
}
export {JSON_LIMIT,FIT_LIMIT};
