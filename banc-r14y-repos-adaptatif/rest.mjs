// R14Y — STRAT-22: conservative adaptive rest preview. Not a recovery diagnosis.
import {fromVerifiedPlanning} from '../banc-r11q-planning/planning.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const DAY=86400000,ck=(v,m)=>{if(!v)throw Error(m)},num=x=>Number.isFinite(x)&&x>=0;
const day=s=>Date.parse(s+'T00:00:00Z')/DAY;
const cautious=['review-before-intensity','defer-intensity-review','stop-and-seek-medical-help'];
export const PILOT=Object.freeze({version:'R14Y-v1',lookbackDays:3,demandingRatio:2,cumulativeRatio:3,postDemandingDays:2,experimental:true});
export function adaptRestPlanning({mode,state,availability,now,caution,loadEvidence}={}){
 ck(mode==='simulation'&&['no-reported-alert','insufficient-context',...cautious].includes(caution),'simulation-required');
 const p=fromVerifiedPlanning(state,availability,now),today=day(localDay(now)),rows=state.trend.rows;
 ck(loadEvidence?.schema==='R14C-load-evidence-v1'&&loadEvidence.simulation===true&&loadEvidence.activePrescription===false&&loadEvidence.coverage?.closedDays===state.trend.confirmedDays,'invalid-load-evidence');
 // The background comparator is a historical workload indicator, not safe capacity.
 const b=loadEvidence.backgroundLoad?.strict;
 const baseline=b?.complete===true&&num(b.lower)&&num(b.upper)&&b.lower>0&&b.upper>=b.lower?b:null;
 const last=rows.slice(39,42);
 ck(last.every(r=>typeof r.closed==='boolean'&&Number.isSafeInteger(r.recordedSessions)&&r.recordedSessions>=0),'invalid-history');
 const known=r=>r.closed&&num(r.strictLower)&&num(r.strictUpper)&&r.strictUpper>=r.strictLower;
 const complete=last.every(known)&&!!baseline;
 const reasons=new Map(),add=(k,r)=>{if(!reasons.has(k))reasons.set(k,[]);if(!reasons.get(k).includes(r))reasons.get(k).push(r)};
 if(baseline){
  for(const r of last)if(known(r)&&r.recordedSessions>0&&r.strictLower>=PILOT.demandingRatio*baseline.upper){
   const d=day(r.date);for(let n=1;n<=PILOT.postDemandingDays;n++)if(d+n>=today)add(d+n,'recent-demanding-load');
  }
  if(last.every(known)&&last.filter(r=>r.recordedSessions>0).length>=2&&last.reduce((a,r)=>a+r.strictLower,0)>=PILOT.cumulativeRatio*baseline.upper)add(today,'accumulated-recent-load');
 }
 if(rows[42].recordedSessions>0)add(today+1,'activity-today-needs-review');
 if(cautious.includes(caution))add(today,'current-caution');
 // Never add a new candidate beyond the established planner. No future recovery assumed.
 const out=p.rows.map(r=>{
  const k=day(r.date),why=reasons.get(k)??[];
  const eligible=r.editable&&r.status==='available'&&r.slot!=='already-recorded';
  const rest=eligible&&why.length>0&&why.some(x=>x==='recent-demanding-load'||x==='accumulated-recent-load');
  const review=eligible&&!rest&&(why.length>0||(!complete&&k===today)||caution==='insufficient-context'&&k===today);
  const slot=rest?'coach-rest':review?'review-required':r.slot;
  const decision=rest?'rest-recommended':review?'review-required':r.slot==='candidate'?'session-opportunity':r.slot==='available-not-selected'?'available-not-selected':r.slot;
  return {...r,slot,decision,reasons:rest||review?[...why,...(!complete?['load-history-incomplete']:[]),...(!why.length&&caution==='insufficient-context'?['context-incomplete']:[])]:[],restActuallyCompleted:false,activeRecoveryPrescribed:false};
 });
 const plannedSlots=out.filter(r=>r.slot==='candidate').length;
 return {...p,rows:out,plannedSlots,restModel:PILOT.version,removedCandidates:p.plannedSlots-plannedSlots,restDays:out.filter(r=>r.slot==='coach-rest').length,reviewDays:out.filter(r=>r.slot==='review-required').length,historyCompleteForPilot:complete,simulation:true,physiologicalRecoveryEstimated:false,activePrescription:false,confirmedRestInferred:false,additionalSlots:0};
}
