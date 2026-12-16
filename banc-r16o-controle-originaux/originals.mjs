// R16O — compare persisted fixture assessment events with original FIT bytes.
// Read-only requalification. Do not repair, remove or recompute any saved result.
import {reviewRecordedRegister} from '../banc-r16m-cycle-integre/pipeline.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const ck=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export async function reviewOriginals({mode,register,resolveOriginal,active=()=>true}={}){
 ck(mode==='simulation'&&typeof resolveOriginal==='function'&&active(),'simulation-required');
 const snapshot=structuredClone(register),replayed=reviewRecordedRegister(snapshot),rows=[];
 for(const a of replayed.attempts){
  ck(active(),'interrupted');
  if(a.kind!=='ftp-review'||a.activityId===null){rows.push({planId:a.planId,status:a.activityId===null?'no-fit-attached':'not-assessment'});continue}
  const e=snapshot.events.find(e=>e.action==='settle-ftp'&&e.binding.planId===a.planId);
  ck(e&&hex(a.activityId)&&e.binding.activityId===a.activityId,'invalid-original-reference');
  // The resolver is supplied by the isolated caller. Never search for a different file.
  const original=await resolveOriginal(a.activityId);ck(active(),'interrupted');
  if(original===null){rows.push({planId:a.planId,status:'original-unavailable'});continue}
  ck(original instanceof ArrayBuffer&&original.byteLength<=16*1024*1024,'invalid-original-response');
  const bytes=original.slice(0),actualHash=await hash(bytes);ck(active(),'interrupted');
  if(actualHash!==a.activityId){rows.push({planId:a.planId,status:'original-hash-divergent'});continue}
  let m;try{checkEnvelope(bytes);m=readFIT(bytes)}catch{rows.push({planId:a.planId,status:'original-unqualified'});continue}
  rows.push({planId:a.planId,status:same(m,e.assessment.messages)?'original-matches-recorded-messages':'recorded-messages-divergent'});
 }
 ck(active()&&same(register,snapshot),'register-changed');
 const relevant=rows.filter(x=>!['no-fit-attached','not-assessment'].includes(x.status));
 return {schema:'R16O-original-review-v1',rows,allAttachedAssessmentOriginalsMatch:relevant.length>0&&relevant.every(x=>x.status==='original-matches-recorded-messages'),attachedAssessments:relevant.length,simulation:true,realProtocolProof:false,realSensorProof:false,resultsModified:false,activePrescription:false};
}
export function publicSummary(r){const counts={};for(const x of r.rows)counts[x.status]=(counts[x.status]??0)+1;return {schema:r.schema,counts,attachedAssessments:r.attachedAssessments,allAttachedAssessmentOriginalsMatch:r.allAttachedAssessmentOriginalsMatch,simulation:true,realProtocolProof:false,resultsModified:false,privateValuesExported:false,activePrescription:false}}
