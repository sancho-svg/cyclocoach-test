function loadBounds(q,profile){
 const ck=(v,m)=>{if(!v)throw Error(m)};
 ck(profile&&[profile.rest,profile.threshold,profile.max].every(x=>Number.isSafeInteger(x)&&x>=35&&x<=220)&&profile.rest<profile.threshold&&profile.threshold<=profile.max,'Profil invalide');
 const span=2*(profile.max-profile.rest),den=span*60000,integer=x=>Number.isSafeInteger(x)&&x>=0;
 ck(q?.zone==='Europe/Paris'&&Array.isArray(q.rows)&&q.rows.length===43&&q.confirmedDays===0&&q.activePrescription===false,'Source non admissible');
 let last=null;
 const rows=q.rows.map((r,i)=>{
  const t=Date.parse(r.date+'T00:00:00Z');ck(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===r.date&&(last===null||t-last===86400000)&&r.dayClosed===false&&integer(r.sessionsSeen),'Calendrier invalide');last=t;
  ck(r.coverageGroups&&typeof r.coverageGroups==='object'&&!Array.isArray(r.coverageGroups),'Groupes absents');
  const groups=Object.entries(r.coverageGroups),out={};let count=0,lo=0,hi=0,unbounded=false,qualified=0,strictSec=0;
  for(const [key,g] of groups){
   ck(/^(road|indoor|virtual)\/(strict|provisional-interior|conditional-candidate|declared-only)$/.test(key)&&integer(g.sessions)&&g.sessions>0&&integer(g.qualifiedSeconds)&&integer(g.observedSeconds)&&g.qualifiedSeconds<=g.observedSeconds&&integer(g.reserveNumerator)&&g.reserveNumerator<=span*g.qualifiedSeconds,'Groupe invalide');
   ck(g.timerMs===null||(integer(g.timerMs)&&g.observedSeconds*1000<=g.timerMs),'Durée incohérente');
   ck(!key.endsWith('/declared-only')||g.qualifiedSeconds===0,'Mesure déclarée invalide');
   const strict=key.endsWith('/strict'),l=strict?1000*g.reserveNumerator:0;
   const h=g.timerMs===null?null:strict?l+span*(g.timerMs-1000*g.qualifiedSeconds):span*g.timerMs;
   ck(integer(l)&&(h===null||integer(h)&&h>=l),'Bornes incohérentes');
   out[key]={lower:l/den,upper:h===null?null:h/den,observed:g.qualifiedSeconds?g.reserveNumerator/span/60:null,strictEvidence:strict,missingTimer:g.timerMs===null};
   count+=g.sessions;lo+=l;qualified+=g.qualifiedSeconds;if(strict)strictSec+=g.qualifiedSeconds;
   if(h===null)unbounded=true;else hi+=h;
  }
  ck(count===r.sessionsSeen&&integer(lo)&&integer(hi),'Inventaire divergent');
  return {date:r.date,status:r.status,recordedSessions:count,qualifiedSeconds:qualified,strictSeconds:strictSec,groups:out,lower:count?lo/den:null,upper:count&&!unbounded?hi/den:null,width:count&&!unbounded?(hi-lo)/den:null,completeCalendar:false,todayOpen:i===42};
 });
 function window(n){const a=rows.slice(42-n,42),recorded=a.filter(r=>r.recordedSessions>0),finite=recorded.every(r=>r.upper!==null);return {days:n,recordedDays:recorded.length,unknownCalendarDays:n,recordedLower:recorded.length?recorded.reduce((s,r)=>s+r.lower,0):null,recordedUpper:recorded.length&&finite?recorded.reduce((s,r)=>s+r.upper,0):null,completeDailyMean:null}}
 return {schema:'R10K-bounded-recorded-load-v1',zone:q.zone,rows,windows:[7,28,42].map(window),method:'bounded-clipped-linear-HRR',assumption:'fraction constrained to [0,1] only during recorded timer; strict observations retained',calendarConfirmed:false,imputed:false,statisticalConfidenceInterval:false,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false,activePrescription:false};
}
export {loadBounds};
