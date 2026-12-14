// R8D: in-memory migration plan. Does not write files, settings or databases.
import {verifyPairs} from '../banc-r8c2-preuves/evidence.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const idOK=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const kinds=['road','indoor','virtual','unknown'];
function group(rows,key){const m=new Map();for(const r of rows){const k=r[key];if(typeof k!=='string'||!k)continue;const a=m.get(k)??[];a.push(r);m.set(k,a);}return m;}
export function buildPlan(a,b,settings){
 check(Array.isArray(a)&&Array.isArray(b)&&Array.isArray(settings)&&a.length<=2000&&b.length<=2000,'Sources invalides');
 for(const rows of [a,b]){check(rows.every(r=>idOK(r.id)&&kinds.includes(r.kind))&&new Set(rows.map(r=>r.id)).size===rows.length,'Identifiants source invalides ou dupliqués');}
 const audit=verifyPairs(a,b),ai=group(a,'id'),bi=group(b,'id'),ak=group(a,'reviewKey'),bk=group(b,'reviewKey'),paired=new Map(),used=new Set();
 function link(l,r,proof){check(!paired.has(l.id)&&!used.has(r.id)&&l.kind===r.kind,'Rapprochement incohérent');paired.set(l.id,{row:r,proof});used.add(r.id);}
 for(const [id,x] of ai){const y=bi.get(id);if(y)link(x[0],y[0],'binary');}
 for(const [k,x] of ak){const y=bk.get(k);if(x.length!==1||y?.length!==1)continue;const l=x[0],r=y[0];if(paired.has(l.id)||used.has(r.id))continue;
  if(l.kind!==r.kind||l.records!==r.records||!l.evidence||l.evidence!==r.evidence)continue;
  if(l.key!==null&&r.key!==null)link(l,r,'records');
  else if(l.key===null&&r.key===null&&l.kind==='indoor')link(l,r,'indoor-no-distance');
 }
 check(paired.size===audit.confirmedEvidencePairs,'Divergence avec R8C2');
 const activities=a.map(l=>{const p=paired.get(l.id);return {id:l.id,kind:l.kind,primary:{source:'cyclocoach',id:l.id},alternate:p?{source:'coros',id:p.row.id}:null,proof:p?.proof??'legacy-only',reviewKey:l.reviewKey??null};});
 for(const r of b)if(!used.has(r.id))activities.push({id:r.id,kind:r.kind,primary:{source:'coros',id:r.id},alternate:null,proof:'coros-only',reviewKey:r.reviewKey??null});
 check(new Set(activities.map(x=>x.id)).size===activities.length,'Collision des identifiants historiques');
 const typeCounts={road:0,indoor:0,virtual:0,unknown:0};
 for(const x of activities)typeCounts[x.kind]++;
 const oldIds=new Set(a.map(x=>x.id)),refs={feelings:0,weather:0,sessions:0,orphan:0,invalid:0};
 const keys=new Set();let invalidSettings=0,unreviewedReferenceCategories=0;
 function ref(k,id){if(!idOK(id)){refs.invalid++;return;}refs[k]++;if(!oldIds.has(id))refs.orphan++;}
 for(const s of settings){
  if(!object(s)||typeof s.id!=='string'||keys.has(s.id)||!s.value||typeof s.value!=='object'){invalidSettings++;continue;}keys.add(s.id);
  if(['feelings','weather'].includes(s.id)){if(!object(s.value)){invalidSettings++;continue;}for(const id of Object.keys(s.value))ref(s.id,id);}
  else if(s.id==='sessions'){if(!Array.isArray(s.value)){invalidSettings++;continue;}for(const v of s.value){if(!object(v)){invalidSettings++;continue;}if(v.rideId!=null)ref('sessions',v.rideId);}}
  else if(!['profile','availability','athlete','tracking','wellness','gridHistory'].includes(s.id))unreviewedReferenceCategories++;
 }
 // Potential same-source overlaps are a separate session-deduplication problem.
 let intervals=[];let unqualifiedIntervals=0;
 for(const x of activities){try{const k=JSON.parse(x.reviewKey);check(Array.isArray(k)&&Number.isSafeInteger(k[0])&&Number.isSafeInteger(k[1])&&k[1]>0,'Intervalle absent');intervals.push([k[0]*1000,k[0]*1000+k[1]]);}catch{unqualifiedIntervals++;}}
 intervals.sort((x,y)=>x[0]-y[0]);let overlaps=0,maxEnd=-Infinity;for(const [start,end] of intervals){if(start<maxEnd)overlaps++;maxEnd=Math.max(maxEnd,end);}
 const reservations=audit.conflicts+audit.ambiguous+audit.missingEvidence+audit.unmatchedCyclocoach+refs.orphan+refs.invalid+invalidSettings+unreviewedReferenceCategories;
 const summary={schema:'R8D-migration-plan-v1',legacyFiles:a.length,corosFiles:b.length,paired:paired.size,additionalCoros:b.length-used.size,legacyOnly:a.length-paired.size,plannedActivityEntries:activities.length,originalFilesRepresented:a.length+b.length,legacyIdsPreserved:a.length,typeCounts,referenceAudit:refs,settingsEntries:settings.length,invalidSettings,unreviewedReferenceCategories,overlappingEntries:overlaps,unqualifiedIntervals,reservations,planReviewable:reservations===0,settingsValuesValidated:false,uniqueSessionsCertified:false,mergeAuthorized:false,restoreAuthorized:false,persisted:false,learningEligible:false,powerTransferToRoadAuthorized:false};
 check(activities.length===a.length+b.length-paired.size,'Comptage incohérent');
 return {activities,summary};
}
