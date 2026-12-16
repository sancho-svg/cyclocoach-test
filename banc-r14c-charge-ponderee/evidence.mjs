// R14C: exploratory recent/background load indicators, NOT physiological readiness scores.
import {trainingContext} from '../banc-r10r-training-context/context.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const DAY=86400000,EPS=1e-8,finite=Number.isFinite,ck=(v,m)=>{if(!v)throw Error(m)};
const number=x=>finite(x)&&x>=0;
export const MODEL=Object.freeze({version:'R14C-v1',recentDays:7,backgroundDays:42,recentHalfLife:3,backgroundHalfLife:21,experimental:true});
const weights=(n,h,offset=0)=>{const a=Array.from({length:42},(_,i)=>{const age=41-i-offset;return age>=0&&age<n?(h===null?1:2**(-age/h)):0}),sum=a.reduce((s,x)=>s+x,0);return a.map(x=>x/sum)};
function bounds(rows,w,strict){
 let low=0,high=0,days=w.filter(x=>Math.abs(x)>1e-15).length,finiteLower=true,finiteUpper=true;
 for(let i=0;i<42;i++){const a=w[i];if(Math.abs(a)<=1e-15)continue;const r=rows[i],l=r[strict?'strictLower':'lower'],h=r[strict?'strictUpper':'upper'];
 if(!r.closed||l===null)return {lower:null,upper:null,days,complete:false};
 if(a>=0){low+=a*l;if(h===null)finiteUpper=false;else high+=a*h}else{high+=a*l;if(h===null)finiteLower=false;else low+=a*h}}
 return {lower:finiteLower?low:null,upper:finiteUpper?high:null,days,complete:finiteLower&&finiteUpper};
}
const direction=x=>!x.complete?'unknown':x.lower>EPS?'higher':x.upper< -EPS?'lower':Math.abs(x.lower)<=EPS&&Math.abs(x.upper)<=EPS?'equal':'overlap';
function both(rows,w){const strict=bounds(rows,w,true),conditional=bounds(rows,w,false);return {strict,conditional,direction:direction(strict)===direction(conditional)?direction(strict):'uncertain-model-dependent'};}
const difference=(a,b)=>a.map((x,i)=>x-b[i]);
export function reviewLoadEvidence({mode,trend,feel,now}={}){
 ck(mode==='simulation','simulation-required');const today=localDay(now),end=Date.parse(today+'T00:00:00Z');
 const ctx=trainingContext(trend,feel),rows=trend.rows;
 ck(rows.length===43&&rows.every((r,i)=>r.date===new Date(end+(i-42)*DAY).toISOString().slice(0,10)&&typeof r.closed==='boolean'&&Number.isSafeInteger(r.recordedSessions)&&r.recordedSessions>=0),'calendar-divergent');
 ck(!rows[42].closed,'today-open-required');
 for(const r of rows){
  const fields=[r.lower,r.upper,r.strictLower,r.strictUpper];
  if(!r.closed){ck(fields.every(v=>v===null),'open-day-load');continue}
  ck(number(r.strictLower)&&number(r.lower)&&r.lower>=r.strictLower-EPS,'invalid-lower');
  ck(r.strictUpper===null||number(r.strictUpper)&&r.strictUpper>=r.strictLower,'invalid-strict-upper');
  ck(r.strictUpper===null?r.upper===null:number(r.upper)&&r.upper>=r.lower-EPS&&r.upper<=r.strictUpper+EPS,'invalid-upper');
  if(!r.recordedSessions)ck(fields.every(v=>v===0),'zero-only-confirmed-no-cycling');
 }
 ck(rows.slice(0,42).filter(r=>r.closed).length===trend.confirmedDays,'closure-count-mismatch');
 for(const [name,n,offset] of [['recent',7,0],['medium',28,0],['long',42,0],['previous35',35,7]]){
  const sample=rows.slice(42-offset-n,42-offset),p=trend.periods[name];ck(p.days===n&&p.confirmedDays===sample.filter(r=>r.closed).length&&p.recordedDays===sample.filter(r=>r.recordedSessions>0).length,'period-divergent');
  for(const [field,k] of [['lower','meanLower'],['upper','meanUpper']]){
   const expected=sample.every(r=>r.closed&&r[field]!==null)?sample.reduce((s,r)=>s+r[field],0)/n:null;
   ck(expected===null?p[k]===null:finite(p[k])&&Math.abs(expected-p[k])<=EPS,'period-mean-divergent');
  }
 }
 const historical=rows.slice(0,42),recent=weights(7,3),background=weights(42,21),prior=weights(7,3,7),older=weights(35,21,7);
 const recentLoad=both(historical,recent),backgroundLoad=both(historical,background),change=both(historical,difference(recent,prior)),relative=both(historical,difference(recent,older)),balance=both(historical,difference(recent,background));
 const signal=relative.direction==='higher'||change.direction==='higher'?'review-load-increase':relative.direction==='unknown'||change.direction==='unknown'||[relative.direction,change.direction].some(x=>x==='uncertain-model-dependent'||x==='overlap')?'insufficient-load-evidence':'no-confirmed-increase';
 const caution=ctx.caution!=='no-reported-alert'?ctx.caution:signal==='review-load-increase'?'review-before-intensity':signal==='insufficient-load-evidence'?'insufficient-context':'no-reported-alert';
 return {schema:'R14C-load-evidence-v1',model:{...MODEL},unit:'heart-reserve-equivalent-minutes-per-day',recentLoad,backgroundLoad,change,relative,balance,signal,caution,coverage:{closedDays:trend.confirmedDays,totalDays:42,todayExcluded:true,todayRecorded:ctx.todayRecorded},fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false,exerciseClearance:false,activePrescription:false,simulation:true,personalFeelingsExported:false};
}
