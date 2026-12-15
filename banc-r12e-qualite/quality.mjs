// R12E: diagnostic classification around the immutable R12A matching algorithm.
import {createMatcher} from '../banc-r12a-gps/matching.mjs';
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const rejectionCodes=['coordinate-invalid','clock-invalid','timestamp-invalid','future-fix','stale-fix','accuracy-invalid','accuracy-insufficient','timestamp-non-increasing','gps-jump','unclassified'];
const acceptedCodes=['off-trace','ambiguous','rejoin-review','progress-review','acquiring','reacquiring','matched-shadow','unclassified'];
function classify(f,wall,seen){
 if(!f||!finite(f.lat)||!finite(f.lon)||Math.abs(f.lat)>75||Math.abs(f.lon)>180)return 'coordinate-invalid';
 if(!finite(wall))return 'clock-invalid';
 if(!Number.isSafeInteger(f.t))return 'timestamp-invalid';
 if(wall-f.t<0)return 'future-fix';
 if(wall-f.t>4000)return 'stale-fix';
 if(!finite(f.accuracy)||f.accuracy<=0)return 'accuracy-invalid';
 if(f.accuracy>15)return 'accuracy-insufficient';
 if(seen!==null&&f.t<=seen)return 'timestamp-non-increasing';
 return 'unclassified';
}
export function createQualityMatcher(model){
 const inner=createMatcher(model);let seen=null;
 const rejected=Object.fromEntries(rejectionCodes.map(k=>[k,0])),accepted=Object.fromEntries(acceptedCodes.map(k=>[k,0]));
 function observe(f,wall){
  const r=inner.observe(f,wall);
  if(r.kind==='invalid-fix'){const code=classify(f,wall,seen);rejected[code]++;return {...r,rejectionCode:code}}
  // R12A advances the timestamp for every input that passes the initial guard, even a jump.
  seen=f.t;
  if(r.kind==='gps-jump'){rejected['gps-jump']++;return {...r,rejectionCode:'gps-jump'}}
  accepted[Object.hasOwn(accepted,r.kind)?r.kind:'unclassified']++;
  return r;
 }
 function summary(){
  const base=inner.summary(),a=Object.values(accepted).reduce((s,x)=>s+x,0),b=Object.values(rejected).reduce((s,x)=>s+x,0);
  return {...base,quality:{schema:'R12E-quality-v1',rejectedByReason:{...rejected},acceptedByStatus:{...accepted},countsConsistent:a===base.accepted&&b===base.rejected&&accepted['off-trace']===base.offTrace&&accepted.ambiguous===base.ambiguous&&accepted['matched-shadow']===base.confirmed&&accepted['rejoin-review']+accepted['progress-review']===base.review,classification:'first-failed-guard',thresholdsExperimental:true,coordinatesExported:false,rawMeasurementsExported:false,gpsAccuracyValidated:false}};
 }
 return Object.freeze({observe,gap:()=>inner.gap(),summary});
}
