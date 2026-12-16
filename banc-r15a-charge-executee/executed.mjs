// R15A — compare a pre-existing daily load budget with a closed actual day.
// No equivalence between a missing FIT and a rest day. Simulation only.
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const DAY=86400000,ck=(v,m)=>{if(!v)throw Error(m)},num=x=>Number.isFinite(x)&&x>=0;
const day=s=>{ck(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'invalid-date');const t=Date.parse(s+'T00:00:00Z');ck(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s,'invalid-date');return t/DAY};
export function reviewExecutedLoad({mode,planning,trend,budgets=[],now}={}){
 ck(mode==='simulation'&&planning?.restModel==='R14Z-v1'&&planning.simulation===true&&planning.activePrescription===false&&Array.isArray(planning.rows)&&planning.rows.length<=14&&Array.isArray(budgets)&&budgets.length<=42,'invalid-input');
 const today=day(localDay(now));ck(planning.asOf===localDay(now)&&Array.isArray(trend?.rows)&&trend.rows.length===43&&trend.rows.every((r,i)=>day(r.date)===today-42+i),'calendar-mismatch');
 const seen=new Set(),ids=new Set(),reasons=new Map();let overruns=0,unqualified=0;
 const add=(n,reason)=>{if(n>=today){const a=reasons.get(n)??[];if(!a.includes(reason))a.push(reason);reasons.set(n,a)}};
 for(const b of budgets){
  const n=day(b?.date);
  ck(n>=today-42&&n<today&&b.source==='simulation-fixture'&&b.basis==='heart-reserve-equivalent-minutes-per-day'&&typeof b.planId==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(b.planId)&&!seen.has(n)&&!ids.has(b.planId)&&num(b.upper)&&b.upper>0&&b.recordedBeforeDay===true,'invalid-prior-budget');
  seen.add(n);ids.add(b.planId);if(n<today-3)continue;
  const r=trend.rows[n-today+42];
  if(!r.closed||!num(r.strictLower)||!num(r.strictUpper)||r.strictUpper<r.strictLower){unqualified++;add(n+1,'prior-load-unqualified');add(n+2,'prior-load-unqualified');continue}
  // Daily total includes free rides and active recovery; no need to match a single FIT.
  if(r.strictLower>b.upper){overruns++;add(n+1,'actual-load-above-plan');add(n+2,'actual-load-above-plan')}
  else if(r.strictUpper>b.upper){unqualified++;add(n+1,'actual-load-overlap');add(n+2,'actual-load-overlap')}
 }
 const rows=planning.rows.map(r=>{
  const why=reasons.get(day(r.date))??[];
  if(!r.editable||r.status!=='available'||r.slot==='already-recorded'||!why.length)return {...r};
  // Keep the stronger existing rest decision. Never promote a rejected slot.
  return {...r,slot:r.slot==='coach-rest'?'coach-rest':'review-required',decision:r.slot==='coach-rest'?'rest-recommended':'review-required',reasons:[...new Set([...(r.reasons??[]),...why])]};
 });
 const plannedSlots=rows.filter(r=>r.slot==='candidate').length;
 return {...planning,rows,plannedSlots,reviewDays:rows.filter(r=>r.slot==='review-required').length,removedCandidates:planning.removedCandidates+planning.plannedSlots-plannedSlots,executedLoadReview:{overruns,unqualified,additionalSlots:0,simulation:true,physiologicalRecoveryEstimated:false}};
}
