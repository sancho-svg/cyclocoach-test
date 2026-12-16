// R15O — incorporate qualified simulated same-day comparisons into recovery review.
// Preserve prior-day checks, never promote a blocked slot or infer actual recovery.
import {compareAndProtect} from '../banc-r15m-journal-budget/journal.mjs';
import {compareQualifiedDay} from '../banc-r15n-chronologie/timing.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const DAY=86400000,ck=(v,m)=>{if(!v)throw Error(m)};
const day=s=>Date.parse(s+'T00:00:00Z')/DAY;
export function reconcileDailyBudget({mode,journal,planning,trend,now,evidence=[]}={}){
 ck(mode==='simulation'&&Array.isArray(evidence)&&evidence.length<=42,'simulation-required');
 // Validate the full journal through R15M before taking a read-only projection.
 const full=compareAndProtect({mode,journal,planning,trend,now}),today=day(localDay(now));
 const records=journal.records.filter(r=>r.recordedBeforeDay),prior={schema:journal.schema,revision:records.length,records};
 const before=compareAndProtect({mode,journal:prior,planning,trend,now});
 const recent=journal.records.filter(r=>!r.recordedBeforeDay&&day(r.date)>=today-42&&day(r.date)<today);
 const by=new Map();
 for(const e of evidence){ck(e?.source==='simulation-fixture'&&recent.some(r=>r.planId===e.planId&&r.date===e.date)&&!by.has(e.planId),'unmatched-evidence');by.set(e.planId,e)}
 const comparisons=recent.map(record=>{
  const r=compareQualifiedDay({mode,record,evidence:by.get(record.planId),dayRow:trend.rows[day(record.date)-today+42],now});
  return {date:record.date,kind:record.kind,status:r.status,timingQualified:r.timing.fixtureTimingQualified,dayTotalNotSingleSession:true};
 });
 const why=new Map();
 for(const c of comparisons){
  if(!['above-budget','overlap-budget','unqualified'].includes(c.status))continue;
  const reason=c.status==='above-budget'?'same-day-actual-above-budget':c.status==='overlap-budget'?'same-day-load-overlap':'same-day-evidence-unqualified';
  for(let n=1;n<=2;n++){const d=day(c.date)+n;if(d>=today)why.set(d,[...(why.get(d)??[]),reason])}
 }
 const base=before.planning;
 const rows=base.rows.map(r=>{
  const reasons=why.get(day(r.date));
  if(!reasons||!r.editable||r.status!=='available'||r.slot==='already-recorded')return r;
  return {...r,slot:r.slot==='coach-rest'?'coach-rest':'review-required',decision:r.slot==='coach-rest'?'rest-recommended':'review-required',reasons:[...new Set([...(r.reasons??[]),...reasons])]};
 });
 const plannedSlots=rows.filter(r=>r.slot==='candidate').length;
 ck(plannedSlots<=planning.plannedSlots&&rows.every((r,i)=>r.slot!=='candidate'||planning.rows[i].slot==='candidate'),'new-slot-forbidden');
 return {schema:'R15O-budget-reconciliation-v1',comparisons:[...full.comparisons.filter(r=>r.recordedBeforeDay),...comparisons].sort((a,b)=>a.date.localeCompare(b.date)),planning:{...base,rows,plannedSlots,reviewDays:rows.filter(r=>r.slot==='review-required').length,removedCandidates:base.removedCandidates+base.plannedSlots-plannedSlots},simulation:true,activePrescription:false,exerciseClearance:false,clockProofEstablished:false,recoveryEstimated:false,catchUpRecommended:false,persisted:false};
}
export function publicSummary(r){return {schema:r.schema,comparedDays:r.comparisons.length,counts:Object.fromEntries(['above-budget','overlap-budget','below-budget','at-budget','unqualified'].map(k=>[k,r.comparisons.filter(x=>x.status===k).length])),simulation:true,privateValuesExported:false,activePrescription:false}}
