// R15B — anticipated workload protects future recovery; simulated budgets only.
// No future readiness or completed rest is inferred.
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const DAY=86400000,ck=(v,m)=>{if(!v)throw Error(m)},num=x=>Number.isFinite(x)&&x>=0;
const day=s=>{ck(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'invalid-date');const t=Date.parse(s+'T00:00:00Z');ck(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s,'invalid-date');return t/DAY};
export const POLICY=Object.freeze({version:'R15B-v1',highLoadRatio:2,cumulativeRatio:3,lookbackDays:3,highLoadProtectionDays:2,experimental:true});
export function anticipateRecovery({mode,planning,trend,forecast=[],now}={}){
 ck(mode==='simulation'&&planning?.restModel==='R14Z-v1'&&planning.simulation===true&&planning.activePrescription===false&&Array.isArray(planning.rows)&&planning.rows.length<=14&&Array.isArray(forecast)&&forecast.length<=14,'invalid-input');
 const today=day(localDay(now));ck(planning.asOf===localDay(now)&&Array.isArray(trend?.rows)&&trend.rows.length===43&&trend.rows.every((r,i)=>day(r.date)===today-42+i),'calendar-mismatch');
 const active=trend.rows.slice(0,39).filter(r=>r.recordedSessions>0),known=r=>r.closed===true&&num(r.strictLower)&&num(r.strictUpper)&&r.strictLower<=r.strictUpper;
 const baseline=trend.rows.slice(0,39).every(known)&&active.length>=4?active.reduce((a,r)=>a+r.strictUpper,0)/active.length:null;
 const by=new Map(),ids=new Set(),dates=new Set(planning.rows.map(r=>r.date));
 for(const b of forecast){
  const n=day(b?.date);ck(n>=today&&dates.has(b.date)&&!by.has(n)&&typeof b.planId==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(b.planId)&&!ids.has(b.planId)&&b.source==='simulation-fixture'&&b.basis==='heart-reserve-equivalent-minutes-per-day'&&['easy','moderate','demanding'].includes(b.intensity)&&num(b.upper)&&b.upper>0&&b.upper<=1440,'invalid-forecast');
  by.set(n,b);ids.add(b.planId);
 }
 let protectThrough=-Infinity,removed=0,reviewed=0,accepted=0,missing=0;
 const loads=new Map(trend.rows.slice(39,42).filter(known).map(r=>[day(r.date),r.strictUpper]));
 const rows=planning.rows.map(r=>{
  const n=day(r.date),b=by.get(n);
  if(!r.editable||r.status!=='available'||r.slot==='already-recorded')return {...r,forecastStatus:b?'not-selected':'none'};
  const block=(why,status='recovery-protected')=>{if(r.slot==='candidate')removed++;return {...r,slot:r.slot==='coach-rest'?'coach-rest':status==='recovery-protected'?'coach-rest':'review-required',decision:r.slot==='coach-rest'||status==='recovery-protected'?'rest-recommended':'review-required',reasons:[...new Set([...(r.reasons??[]),why])],forecastStatus:b?'deferred':'none',restActuallyCompleted:false,activeRecoveryPrescribed:false}};
  if(n<=protectThrough)return block('recovery-after-anticipated-demanding-session');
  if(r.slot!=='candidate')return {...r,forecastStatus:b?'not-selected':'none'};
  if(!b){missing++;return {...r,forecastStatus:'budget-not-yet-qualified'};}
  // Use upper bounds conservatively; absent historical days are not filled with zero.
  if(baseline!==null&&baseline>0){
   const sum=[n-2,n-1].reduce((a,d)=>a+(loads.get(d)??0),0)+b.upper;
   if([n-2,n-1].some(d=>loads.has(d)&&loads.get(d)>0)&&sum>=POLICY.cumulativeRatio*baseline){reviewed++;return block('anticipated-cumulative-load','review-required')}
  }
  accepted++;loads.set(n,b.upper);
  if(b.intensity==='demanding'||baseline!==null&&baseline>0&&b.upper>=POLICY.highLoadRatio*baseline)protectThrough=n+POLICY.highLoadProtectionDays;
  return {...r,forecastStatus:'provisional-budget-reviewed'};
 });
 const plannedSlots=rows.filter(r=>r.slot==='candidate').length;
 return {...planning,rows,plannedSlots,restDays:rows.filter(r=>r.slot==='coach-rest').length,reviewDays:rows.filter(r=>r.slot==='review-required').length,removedCandidates:planning.removedCandidates+removed,anticipatedLoadReview:{version:POLICY.version,reviewedBudgets:accepted,missingBudgets:missing,cumulativeReviews:reviewed,removedCandidates:removed,baselineAvailable:baseline!==null&&baseline>0,additionalSlots:0,simulation:true,futureRecoveryInferred:false,activePrescription:false}};
}
