import {loadBounds} from '../banc-r10k-load-bounds/bounds.mjs';
function conditionalBounds(q,profile){
 const strict=loadBounds(q,profile),span=2*(profile.max-profile.rest),den=span*60000,ck=(v,m)=>{if(!v)throw Error(m)};
 const rows=strict.rows.map((r,i)=>{
  let low=0,high=0,unknown=false,conditionalSeconds=0,acceptedSeconds=0,knownMs=0,allKnown=true;
  const groups={};
  for(const [key,g] of Object.entries(q.rows[i].coverageGroups)){
   const mode=key.split('/')[1],eligible=['strict','provisional-interior','conditional-candidate'].includes(mode);
   const seconds=eligible?g.qualifiedSeconds:0, l=eligible?1000*g.reserveNumerator:0;
   const h=g.timerMs===null?null:l+span*(g.timerMs-1000*seconds);
   ck(Number.isSafeInteger(l)&&l>=0&&(h===null||Number.isSafeInteger(h)&&h>=l),'Bornes conditionnelles invalides');
   const prev=r.groups[key],a=l/den,b=h===null?null:h/den;
   ck(a>=prev.lower-1e-10&&(prev.upper===null?b===null:b!==null&&b<=prev.upper+1e-10),'Intervalle divergent du strict');
   groups[key]={mode,lower:a,upper:b,conditional:mode!=='strict'&&eligible,acceptedSeconds:seconds};
   low+=l;acceptedSeconds+=seconds;if(mode!=='strict')conditionalSeconds+=seconds;
   if(h===null){unknown=true;allKnown=false}else{high+=h;knownMs+=g.timerMs}
  }
  ck([low,high,knownMs,acceptedSeconds,conditionalSeconds].every(Number.isSafeInteger),'Somme hors limite');
  const lower=r.recordedSessions?low/den:null,upper=r.recordedSessions&&!unknown?high/den:null;
  return {date:r.date,todayOpen:r.todayOpen,recordedSessions:r.recordedSessions,strictLower:r.lower,strictUpper:r.upper,lower,upper,conditionalSeconds,acceptedSeconds,coverage:allKnown&&knownMs>0?acceptedSeconds*1000/knownMs:null,narrower:r.width!==null&&upper!==null&&(upper-lower)<r.width-1e-9,groups};
 });
 const windows=[7,28,42].map(days=>{
  const recorded=rows.slice(42-days,42).filter(r=>r.recordedSessions>0);
  return {days,recordedDays:recorded.length,lower:recorded.length?recorded.reduce((n,r)=>n+r.lower,0):null,upper:recorded.length&&recorded.every(r=>r.upper!==null)?recorded.reduce((n,r)=>n+r.upper,0):null,completeDailyMean:null};
 });
 return {schema:'R10M-conditional-load-v1',rows,windows,assumption:'existing temporal interior models are accepted only in this scenario; no promotion',strictUnchanged:true,calendarConfirmed:false,imputed:false,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false,activePrescription:false};
}
export {conditionalBounds};
