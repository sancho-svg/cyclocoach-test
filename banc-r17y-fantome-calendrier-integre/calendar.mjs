// R17Y — connect observed-reference ranking to appointment arbitration.
// Only simulated plans; a recorded portion must never masquerade as an entire historical ride.
import {previewGhostAppointment} from '../banc-r17f-fantome-calendrier/calendar.mjs';
import {rankObservedReferences} from '../banc-r17x-fantome-classement/ranking.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)};
export async function previewRankedGhost({mode,ledger,history,planning,context,today,now,assessmentReady=false,originals=[],limits,recovery,active=()=>true}={}){
 ck(mode==='simulation'&&Number.isSafeInteger(now)&&localDay(now)===today&&active(),'current-simulation-required');
 const base=previewGhostAppointment({mode,ledger,history,planning,context,today,assessmentReady});
 const result=(preview,ranking=null)=>({...preview,schema:'R17Y-ranked-calendar-v1',rankingSummary:ranking?{count:ranking.candidates.length,status:ranking.status}:null,summary:{...preview.summary,activePrescription:false},referenceScope:'observed-section-only',referenceApproved:false,readyForRealExecution:false});
 // Only examine the FITs when the ghost is due and the ordinary calendar permits substitution.
 if(base.summary.reason!=='reference-not-qualified')return result(base);
 const slot=base.rows.find(r=>r.appointment?.kind==='guided');
 ck(slot&&Array.isArray(originals),'missing-slot');
 // Conditions are specific to both the historical original and the proposed day.
 const dayBound=originals.map(x=>({...x,conditions:x.conditions?.date===slot.date?x.conditions:null}));
 const used=Array.from(new Set(history.attempts.map(a=>a.activityId)));
 const ranking=await rankObservedReferences({mode,originals:dayBound,limits,now,context:recovery,used,active});
 ck(active(),'interrupted');
 if(ranking.status!=='fixture-review-candidate'||!ranking.reviewCandidateId){
  return result({...base,summary:{...base.summary,reason:ranking.reason??(ranking.status==='conditions-pending'?'conditions-not-qualified':'reference-not-qualified')}},ranking);
 }
 const candidate=ranking.candidates.find(c=>c.id===ranking.reviewCandidateId&&c.conditionsQualified);
 ck(candidate,'ranking-divergent');
 const preview=previewGhostAppointment({mode,ledger,history,planning,context,today,assessmentReady,selection:{schema:'R17D-selection-v1',simulation:true,status:'fixture-candidate',candidate:{id:candidate.id}},conditions:{source:'simulation-fixture',date:slot.date,activityId:candidate.id,routeQualified:true,weatherComparable:true,recoveryReviewed:true}});
 // The legacy adapter is internal and fixture-only. The output explicitly labels the recorded portion.
 return result({...preview,rows:preview.rows.map(r=>r.appointment?.kind==='ghost'?{...r,appointment:{...r.appointment,referenceScope:'observed-section-only',requiresBoundaryReview:true,requiresDayReview:true,referenceApproved:false}}:r)},ranking);
}
export function publicSummary(r){return {schema:r.schema,ghostDue:r.summary.ghostDue,appointment:r.summary.appointment,reason:r.summary.reason,rankingSummary:r.rankingSummary,additionalSlots:0,referenceApproved:false,activePrescription:false,simulation:true,privateValuesExported:false}}
