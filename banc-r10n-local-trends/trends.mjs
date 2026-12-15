function localTrends(c,inv,source,proof=null){
 const ck=(v,m)=>{if(!v)throw Error(m)},hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),day=s=>{ck(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'Date invalide');const t=Date.parse(s+'T00:00:00Z');ck(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s,'Date invalide');return t/86400000};
 ck(c?.schema==='R10M-conditional-load-v1'&&c.strictUnchanged===true&&c.calendarConfirmed===false&&c.imputed===false&&c.activePrescription===false&&Array.isArray(c.rows)&&c.rows.length===43&&inv?.zone==='Europe/Paris'&&Array.isArray(inv.rows)&&inv.rows.length===43&&Array.isArray(source)&&source.length===3&&source.every(hex),'Source non admissible');
 const end=day(inv.asOf),confirmed=new Set(),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 if(proof!==null){
  ck(proof?.schema==='R10N-local-confirmation-v1'&&proof.zone===inv.zone&&proof.asOf===inv.asOf&&same(proof.source,source)&&proof.attestation==='all-cycling-sessions-recorded-in-local-days'&&Array.isArray(proof.ranges)&&proof.ranges.length>=1&&proof.ranges.length<=42,'Confirmation divergente');
  for(const r of proof.ranges){const a=day(r.from),b=day(r.to);ck(a>=end-42&&a<=b&&b<end,'Période non clôturable');for(let n=a;n<=b;n++){ck(!confirmed.has(n),'Période dupliquée');confirmed.add(n)}}
 }
 const number=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
 const rows=c.rows.map((r,i)=>{
  const v=inv.rows[i],n=day(r.date),closed=confirmed.has(n),count=r.recordedSessions;
  ck(n===end-42+i&&r.date===v.date&&v.dayClosed===false&&r.todayOpen===(i===42)&&Number.isSafeInteger(count)&&count>=0&&count===v.overlaps,'Calendrier divergent');
  if(count){ck(number(r.strictLower)&&number(r.lower)&&r.lower>=r.strictLower-1e-9&&(r.strictUpper===null?r.upper===null:number(r.strictUpper)&&number(r.upper)&&r.upper>=r.lower-1e-9&&r.upper<=r.strictUpper+1e-9),'Bornes divergentes');}
  else ck([r.lower,r.upper,r.strictLower,r.strictUpper].every(x=>x===null),'Charge sans activité');
  const status=i===42?'today-open':!closed?(count?'recorded-unconfirmed':'unknown'):!count?'confirmed-no-cycling':r.upper===null?'confirmed-unbounded':'confirmed-bounded';
  return {date:r.date,status,closed,recordedSessions:count,recordedLower:r.lower,recordedUpper:r.upper,strictLower:closed?(count?r.strictLower:0):null,strictUpper:closed?(count?r.strictUpper:0):null,lower:closed?(count?r.lower:0):null,upper:closed?(count?r.upper:0):null};
 });
 function period(start,stop){
  const rr=rows.slice(start,stop),days=rr.length,n=rr.filter(r=>r.closed).length,recorded=rr.filter(r=>r.recordedSessions>0);
  const sum=(field,a)=>a.reduce((s,r)=>s+r[field],0);
  const mean=(key)=>n===days&&rr.every(r=>r[key]!==null)?sum(key,rr)/days:null;
  return {days,confirmedDays:n,recordedDays:recorded.length,recordedLower:recorded.length?sum('recordedLower',recorded):null,recordedUpper:recorded.length&&recorded.every(r=>r.recordedUpper!==null)?sum('recordedUpper',recorded):null,meanLower:mean('lower'),meanUpper:mean('upper'),strictMeanLower:mean('strictLower'),strictMeanUpper:mean('strictUpper')};
 }
 const recent=period(35,42),medium=period(14,42),long=period(0,42),previous21=period(14,35),previous35=period(0,35);
 function compare(a,b,strict=false){
  const lo=strict?'strictMeanLower':'meanLower',hi=strict?'strictMeanUpper':'meanUpper';
  if([a[lo],a[hi],b[lo],b[hi]].some(x=>x===null))return {differenceLower:null,differenceUpper:null,direction:'unknown'};
  const l=a[lo]-b[hi],h=a[hi]-b[lo];
  return {differenceLower:l,differenceUpper:h,direction:l>1e-9?'higher':h< -1e-9?'lower':Math.abs(l)<=1e-9&&Math.abs(h)<=1e-9?'equal':'overlap'};
 }
 return {schema:'R10N-local-trends-v1',zone:inv.zone,rows,confirmedDays:confirmed.size,periods:{recent,medium,long,previous21,previous35},comparison21:compare(recent,previous21),comparison35:compare(recent,previous35),strictComparison35:compare(recent,previous35,true),modelConditional:true,cyclingOnly:true,imputed:false,persisted:false,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false,activePrescription:false};
}
export {localTrends};
