// R18K — prepare a private, read-only route review, never an active prescription.
// Original identity and observed boundaries are rechecked. No automatic partial-route acceptance.
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {reviewObservedRoute} from '../banc-r17v-fantome-bornes-observees/review.mjs';
import {createInventorySession} from '../banc-r18j-fantome-original-verifie/session.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export async function preparePrivateReview(original,{active=()=>true}={}){
 ck(active()&&original?.schema==='R18J-private-original-v1'&&hex(original.id)&&original.raw instanceof ArrayBuffer&&original.referenceApproved===false,'original-required');
 const raw=original.raw.slice(0);checkEnvelope(raw);
 ck(await hash(raw)===original.id&&active(),'original-integrity-failure');
 const messages=readFIT(raw),r=reviewObservedRoute(messages,{active});
 ck(r.status==='observed-section-candidate'&&r.trace.gaps.length===0&&same(r.trace,original.trace),'trace-divergent');
 const s=messages.find(x=>x.global===18).fields,t=r.trace;
 const exactRecordedBoundaries=t.startOffsetMs===0&&t.endOffsetMs===0&&t.elapsedS*1000===s[7];
 // Exact recorded boundaries do not establish road identity, traffic cause or safety.
 return {schema:'R18K-private-route-review-v1',status:'review-required',id:original.id,trace:t,observedLengthM:t.lengthM,observedElapsedS:t.elapsedS,declaredElapsedMs:s[7],declaredDistanceM:s[9]/100,exactRecordedBoundaries,requiredReviews:['whole-original-route-and-direction','road-surface-and-access','start-finish-safety','stop-causes-and-coverage','weather','recovery','training-envelope','previous-reference-use'],fullSessionReplayProven:false,referenceApproved:false,activePrescription:false,realExecutionAuthorized:false};
}
export function createLocalPreparation(){
 const session=createInventorySession();let epoch=0,busy=false;
 const clear=()=>{epoch++;session.clear()};
 async function run({explicit=false,active=()=>true,progress=()=>{}}={}){
  ck(explicit===true&&typeof navigator!=='undefined'&&!navigator.onLine&&active()&&!busy,'explicit-offline-required');
  busy=true;const token=epoch,day=localDay(Date.now()),guard=()=>active()&&!navigator.onLine&&token===epoch&&localDay(Date.now())===day;
  try{
   const r=await session.review({explicit:true,active:guard,progress});
   ck(guard(),'interrupted');const candidates=r.privateReview?.candidates??[];
   return {schema:'R18K-local-preparation-v1',status:r.privateReview?'candidates-available':'inventory-incomplete',summary:r.summary,candidates:structuredClone(candidates),referenceApproved:false,activePrescription:false};
  }finally{busy=false}
 }
 async function prepare(id,{explicit=false,active=()=>true}={}){
  ck(explicit===true&&hex(id)&&typeof navigator!=='undefined'&&!navigator.onLine&&active()&&!busy,'explicit-offline-required');
  busy=true;const token=epoch,day=localDay(Date.now()),guard=()=>active()&&!navigator.onLine&&token===epoch&&localDay(Date.now())===day;
  try{const original=await session.resolve(id,{explicit:true,active:guard}),r=await preparePrivateReview(original,{active:guard});ck(guard(),'interrupted');return r}
  finally{busy=false}
 }
 return Object.freeze({run,prepare,clear});
}
export function publicSummary(r){return {schema:r.schema,status:r.status,exactRecordedBoundaries:r.exactRecordedBoundaries===true,requiredReviews:r.requiredReviews?.length??0,referenceApproved:false,fullSessionReplayProven:false,activePrescription:false,privateValuesExported:false,realExecutionAuthorized:false}}
