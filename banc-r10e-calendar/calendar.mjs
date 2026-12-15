function qualifyDays(d,source,confirmation=null){
 const check=(v,m)=>{if(!v)throw Error(m)};
 const day=s=>{check(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'Date invalide');const t=Date.parse(s+'T00:00:00Z');check(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s,'Date invalide');return t/86400000};
 const hashes=x=>Array.isArray(x)&&x.length===3&&x.every(y=>typeof y==='string'&&/^[a-f0-9]{64}$/.test(y));
 check(hashes(source)&&d?.reference==='archived-current-profile-retrospective'&&d.dayBasis==='activity-start-UTC'&&d.todayIncluded===true&&Array.isArray(d.series)&&d.series.length===43,'Source quotidienne non admissible');
 const end=day(d.series[42].date),first=end-42;
 let confirmed=new Set();
 if(confirmation!==null){
  check(confirmation?.schema==='R10E-explicit-calendar-v1'&&hashes(confirmation.source)&&JSON.stringify(confirmation.source)===JSON.stringify(source)&&confirmation.asOf===d.series[42].date&&confirmation.attestation==='all-training-recorded-in-utc-days'&&Array.isArray(confirmation.ranges)&&confirmation.ranges.length>0&&confirmation.ranges.length<=42,'Confirmation absente, périmée ou divergente');
  for(const r of confirmation.ranges){const a=day(r.from),b=day(r.to);check(a>=first&&a<=b&&b<end,'Période non clôturable');for(let n=a;n<=b;n++){check(!confirmed.has(n),'Période dupliquée');confirmed.add(n)}}
 }
 const rows=d.series.map((r,i)=>{
  const n=day(r.date);check(n===first+i&&r.dayClosed===false&&['unknown','activities-recorded'].includes(r.status)&&r.groups&&typeof r.groups==='object'&&!Array.isArray(r.groups),'Journée divergente');
  const groups=Object.entries(r.groups);check((groups.length>0)===(r.status==='activities-recorded'),'Activités incohérentes');
  let load=0,allMeasured=groups.length>0;
  for(const [key,a] of groups){
   check(/^(road|indoor|virtual)\/(strict|provisional-interior|conditional-candidate|declared-only)$/.test(key)&&Number.isSafeInteger(a.files)&&a.files>0&&Number.isSafeInteger(a.declaredTimerMs)&&a.declaredTimerMs>0&&Number.isSafeInteger(a.qualifiedSeconds)&&a.qualifiedSeconds>=0&&a.qualifiedSeconds*1000<=a.declaredTimerMs&&Number.isFinite(a.coverage)&&Math.abs(a.coverage-100*a.qualifiedSeconds*1000/a.declaredTimerMs)<1e-8,'Couverture invalide');
   check(a.qualifiedSeconds===0?a.equivalentMinutes===null:Number.isFinite(a.equivalentMinutes)&&a.equivalentMinutes>=0&&a.equivalentMinutes<=a.qualifiedSeconds/60+1e-8,'Charge invalide');
   check(!key.endsWith('/declared-only')||a.qualifiedSeconds===0,'Mode non qualifié');
   allMeasured=allMeasured&&key.endsWith('/strict')&&a.qualifiedSeconds*1000===a.declaredTimerMs;
   load+=a.equivalentMinutes??0;
  }
  const closed=confirmed.has(n),status=n===end?'today-open':!closed?(groups.length?'recorded-unconfirmed':'unknown'):!groups.length?'confirmed-rest':allMeasured?'confirmed-training':'confirmed-incomplete-load';
  return {date:r.date,status,closed,observedLoad:groups.some(([,a])=>a.equivalentMinutes!==null)?load:null,qualifiedLoad:status==='confirmed-rest'?0:status==='confirmed-training'?load:null};
 });
 function win(a,b){const r=rows.slice(a,b),known=r.filter(x=>x.qualifiedLoad!==null);return {days:r.length,known:known.length,unknown:r.length-known.length,mean:known.length===r.length?known.reduce((s,x)=>s+x.qualifiedLoad,0)/r.length:null}}
 const recent=win(35,42),medium=win(14,42),long=win(0,42),baseline=win(0,35);
 return {rows,recent,medium,long,baseline,ratio:recent.mean!==null&&baseline.mean>0?recent.mean/baseline.mean:null,confirmedDays:confirmed.size,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false,activePrescription:false,persisted:false};
}
export {qualifyDays};
