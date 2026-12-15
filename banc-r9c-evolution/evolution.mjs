// R9C: exposure changes, not fitness changes. Compare disjoint periods.
const modes=['strict','provisional-interior','conditional-candidate','declared-only'];
const kinds=['road','indoor','virtual'];
const check=(x,m)=>{if(!x)throw Error(m)};
const nn=x=>Number.isSafeInteger(x)&&x>=0;
const fields=['files','declaredTimerMs','heartSeconds','qualifiedSeconds'];
const valid=a=>a&&fields.every(k=>nn(a[k]))&&a.qualifiedSeconds<=a.heartSeconds&&a.heartSeconds*1000<=a.declaredTimerMs;
function difference(a,b){check(valid(a)&&valid(b),'Durées incohérentes');const d=Object.fromEntries(fields.map(k=>[k,a[k]-b[k]]));check(valid(d),'Fenêtres non emboîtées');return d;}
function period(a,days){check(valid(a),'Période invalide');return {days,files:a.files,declaredMinutes:a.declaredTimerMs/60000,declaredMinutesPerWeek:a.declaredTimerMs/60000*7/days,qualifiedMinutes:a.qualifiedSeconds/60,coveragePercent:a.declaredTimerMs?100*a.qualifiedSeconds*1000/a.declaredTimerMs:null};}
export function evolution(c){
 check(c?.schema==='R9A-coach-context-v1'&&c.readOnly===true&&c.periodBasis==='archived-anchor-not-current-calendar'&&nn(c.ageDays)&&c.currentDayAligned===(c.ageDays===0)&&c.permissions&&Object.values(c.permissions).every(v=>v===false),'Contexte non admissible');
 const groups={};
 for(const k of kinds){groups[k]={};for(const m of modes){
  const a=c.periods['7'][k][m],b=c.periods['28'][k][m],d=c.periods['42'][k][m],whole=c.periods.all[k][m];
  difference(whole,d);
  const recent=period(a,7),prior=period(difference(b,a),21),older=period(difference(d,b),14);
  const delta=recent.declaredMinutesPerWeek-prior.declaredMinutesPerWeek;
  groups[k][m]={recent,prior,older,weeklyDeclaredMinutesDifference:delta,relativeDeclaredVolumePercent:prior.declaredMinutesPerWeek>0?100*delta/prior.declaredMinutesPerWeek:null,coverageComparable:recent.coveragePercent!==null&&prior.coveragePercent!==null&&recent.coveragePercent>=80&&prior.coveragePercent>=80&&Math.abs(recent.coveragePercent-prior.coveragePercent)<=10,interpretation:'archive-exposure-only'};
 }}
 return {schema:'R9C-exposure-evolution-v1',ageDays:c.ageDays,anchor:c.anchor,periods:'7 recent days / preceding 21 days / preceding 14 days',groups,archiveCompletenessKnown:false,fitnessChangeInferred:false,recoveryEstimated:false,automaticAdaptation:false};
}
export function publicSummary(r){return {schema:r.schema,ageDays:r.ageDays,groups:Object.fromEntries(kinds.map(k=>[k,Object.fromEntries(modes.map(m=>[m,{coverageComparable:r.groups[k][m].coverageComparable,hasPrior:r.groups[k][m].prior.files>0,hasRecent:r.groups[k][m].recent.files>0}]))])),fitnessChangeInferred:false,recoveryEstimated:false,automaticAdaptation:false};}
