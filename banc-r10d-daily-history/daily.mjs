function dailyEntries(entries,profile,asOf){
 const assert=(v,m)=>{if(!v)throw Error(m)};
 const date=s=>{assert(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'Date invalide');const t=Date.parse(s+'T00:00:00Z');assert(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s,'Date invalide');return t/86400000};
 const end=date(asOf),kinds=['road','indoor','virtual'],modes=['strict','provisional-interior','conditional-candidate','declared-only'];
 assert(profile&&[profile.rest,profile.threshold,profile.max].every(x=>Number.isSafeInteger(x)&&x>=35&&x<=220)&&profile.rest<profile.threshold&&profile.threshold<=profile.max,'Profil invalide');
 assert(Array.isArray(entries)&&entries.length<=10000,'Inventaire invalide');
 const span=2*(profile.max-profile.rest), map=new Map(),totals={};let older=0;
 const blank=()=>({files:0,declaredTimerMs:0,qualifiedSeconds:0,reserveNumerator:0});
 function add(a,r){for(const k of Object.keys(a)){a[k]+=r[k];assert(Number.isSafeInteger(a[k]),'Somme hors limite')}}
 function render(a){return {files:a.files,declaredTimerMs:a.declaredTimerMs,qualifiedSeconds:a.qualifiedSeconds,equivalentMinutes:a.qualifiedSeconds?a.reserveNumerator/span/60:null,coverage:a.declaredTimerMs?100*a.qualifiedSeconds*1000/a.declaredTimerMs:null}}
 for(const e of entries){
  assert(Number.isSafeInteger(e.day)&&e.day>=0&&e.day<=end&&kinds.includes(e.kind)&&modes.includes(e.mode),'Jour ou source invalide');
  const r=e.result,z=r?.zoneSeconds;assert(r&&z&&['files','declaredTimerMs','heartSeconds','inRangeSeconds','reserveNumerator'].every(k=>Number.isSafeInteger(r[k])&&r[k]>=0)&&['belowRest','aboveMax'].every(k=>Number.isSafeInteger(z[k])&&z[k]>=0)&&r.files===1&&r.declaredTimerMs>0&&r.heartSeconds*1000<=r.declaredTimerMs&&r.inRangeSeconds===r.heartSeconds-z.belowRest-z.aboveMax&&r.reserveNumerator<=span*r.inRangeSeconds,'Charge non qualifiée');
  assert(e.mode!=='declared-only'||r.inRangeSeconds===0,'Durée non qualifiée');
  const key=e.kind+'/'+e.mode,a={files:1,declaredTimerMs:r.declaredTimerMs,qualifiedSeconds:r.inRangeSeconds,reserveNumerator:r.reserveNumerator};
  add(totals[key]??=blank(),a);
  if(e.day<end-42){older++;continue}
  let d=map.get(e.day);if(!d){d={};map.set(e.day,d)}add(d[key]??=blank(),a);
 }
 const series=Array.from({length:43},(_,i)=>{const n=end-42+i,d=map.get(n);return {date:new Date(n*86400000).toISOString().slice(0,10),status:d?'activities-recorded':'unknown',dayClosed:false,groups:Object.fromEntries(Object.entries(d??{}).map(([k,a])=>[k,render(a)]))}});
 return {series,totals:Object.fromEntries(Object.entries(totals).map(([k,a])=>[k,render(a)])),activities:entries.length,older,reference:'archived-current-profile-retrospective',dayBasis:'activity-start-UTC',todayIncluded:true,restInferred:false,historyComplete:false,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false,activePrescription:false};
}
function verifyDaily(d,index){
 const assert=(v,m)=>{if(!v)throw Error(m)};
 let n=0;
 for(const [kind,modes] of Object.entries(index.indexSport.all))for(const [mode,x] of Object.entries(modes)){
 const a=d.totals[kind+'/'+mode],c=index.indexHistory.coverage.all[kind][mode];
 n+=c.files;
 assert(c.files?(a&&a.files===c.files&&a.qualifiedSeconds===x.qualifiedSeconds&&a.coverage===x.coveragePercent&&(x.equivalentMinutes===null?a.equivalentMinutes===null:Math.abs(a.equivalentMinutes-x.equivalentMinutes)<1e-8)):!a,'Divergence avec R8N');
 }
 assert(n===d.activities,'Inventaire divergent');return true;
}
function publicDaily(d){
 return {schema:'R10D-daily-review-v1',activities:d.activities,daysRepresented:d.series.length,recordedDays:d.series.filter(x=>x.status==='activities-recorded').length,unknownDays:d.series.filter(x=>x.status==='unknown').length,verified:true,readOnly:true,restInferred:false,historyComplete:false,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false,activeApplicationModified:false,activationAuthorized:false};
}
export {dailyEntries,verifyDaily,publicDaily};
