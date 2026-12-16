// R14J — separate reference cohorts, not a physiological score.
import {reviewAthleteEvidence} from '../banc-r14e-synthese-forme/review.mjs';
import {inspectReferenceBundle} from '../banc-r14i-archives-reference/reader.mjs';
const kinds=['road-speed','indoor-power'],order=['stop-and-seek-medical-help','defer-intensity-review','review-before-intensity','insufficient-context','no-reported-alert'];
const ck=(x,m)=>{if(!x)throw Error(m)};
export function combineReferenceEvidence({mode,archive,referenceByKind,trend,feel,now}={}){
 ck(mode==='simulation','simulation-required');
 const s=archive?.summary,r=archive?.records;
 ck(s?.schema==='R14I-reference-archive-v1'&&s.simulation===true&&s.archivesVerified===2&&s.indexVerified===true&&s.allFitIntegrityVerified===true&&s.primaryCountedOnce===true&&s.readOnly===true&&s.activeApplicationModified===false&&s.provenanceQualifiedBeyondIntegrity===false&&Array.isArray(r)&&r.length<=500&&s.accepted===r.length&&Number.isSafeInteger(s.requested)&&s.requested>=0&&s.inspected===s.requested&&Object.values(s.rejected??{}).every(x=>Number.isSafeInteger(x)&&x>=0)&&s.accepted+Object.values(s.rejected??{}).reduce((a,b)=>a+b,0)===s.requested,'archive-review-inconsistent');
 ck(referenceByKind&&typeof referenceByKind==='object'&&!Array.isArray(referenceByKind)&&Object.keys(referenceByKind).every(k=>kinds.includes(k)),'invalid-reference-set');
 const seen=new Set();for(const x of r){ck(x&&kinds.includes(x.kind)&&typeof x.activityId==='string'&&!seen.has(x.activityId),'duplicate-or-unqualified-record');seen.add(x.activityId);}
 const base=reviewAthleteEvidence({mode,trend,feel,reference:null,records:null,now}),cohorts={};
 const cautions=[base.load.caution];let unassigned=0;
 for(const k of kinds){
  const rows=r.filter(x=>x.kind===k),ref=referenceByKind[k];
  if(ref==null){unassigned+=rows.length;cohorts[k]={state:'reference-not-defined',records:rows.length,comparison:null,signal:'inconclusive'};continue}
  ck(ref.kind===k,'reference-kind-mismatch');
  const q=reviewAthleteEvidence({mode,trend,feel,reference:ref,records:rows,now});
  cohorts[k]={state:'reviewed',records:rows.length,comparison:q.performance,signal:q.performanceSignal};
  cautions.push(q.caution);
 }
 const signals=Object.values(cohorts).filter(x=>x.state==='reviewed').map(x=>x.signal);
 const favorable=signals.includes('favorable-observation'),adverse=signals.includes('review-adverse-observation'),inconclusive=!signals.length||signals.includes('inconclusive');
 if(inconclusive||unassigned||s.requested>s.accepted)cautions.push('insufficient-context');
 const interpretation=favorable&&adverse?'discordant-environments':adverse?'investigate-adverse-observation':favorable&&base.load.signal==='review-load-increase'?'mixed-load-and-performance':favorable?'favorable-observation-not-clearance':'no-readiness-conclusion';
 return {schema:'R14J-reference-evidence-v1',load:base.load,cohorts,interpretation,caution:cautions.sort((a,b)=>order.indexOf(a)-order.indexOf(b))[0],coverage:{requested:s.requested,accepted:s.accepted,unassigned,excluded:s.requested-s.accepted},assessment:{fitness:'not-estimated',fatigue:'not-estimated',recovery:'not-estimated'},simulation:true,activePrescription:false,guidedSessionAuthorized:false,ftpAuthorized:false,thresholdChangeAuthorized:false,coordinatesExported:false,datesExported:false,personalFeelingsExported:false};
}
export async function reviewArchiveEvidence(bundle,{mode,requests,referenceByKind,trend,feel,now,active=()=>true,progress,inflate}={}){
 ck(mode==='simulation','simulation-required');
 const archive=await inspectReferenceBundle(bundle,{mode,requests,now,active,progress,inflate});ck(active(),'Interruption');
 const result=combineReferenceEvidence({mode,archive,referenceByKind,trend,feel,now});ck(active(),'Interruption');return result;
}
