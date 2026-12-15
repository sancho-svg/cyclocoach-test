// R9A: read-only descriptive context, never a prescription or a readiness score.
const modes=['strict','provisional-interior','conditional-candidate','declared-only'];
const kinds=['road','indoor','virtual'];
const check=(x,m)=>{if(!x)throw Error(m)};
const nn=x=>Number.isSafeInteger(x)&&x>=0;
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function day(s){check(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'Date UTC requise');const t=Date.parse(s+'T00:00:00Z');check(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s,'Date invalide');return t/86400000;}
export function sourceIdentity(bundle){check(bundle?.schema==='R8F-isolated-archive-v1'&&[bundle.jsonHash,bundle.zipHash,bundle.indexHash].every(hash),'Source non reconnue');return Object.freeze([bundle.jsonHash,bundle.zipHash,bundle.indexHash]);}
export function matchesSource(context,bundle){try{return context?.schema==='R9A-coach-context-v1'&&context.source.length===3&&sourceIdentity(bundle).every((v,i)=>v===context.source[i]);}catch{return false;}}
function row(a,c){
 check(a&&c&&[a.files,a.declaredTimerMs,a.heartSeconds,c.files,c.qualifiedSeconds,c.excludedOutsideReferenceSeconds].every(nn)&&a.files===c.files&&c.qualifiedSeconds+c.excludedOutsideReferenceSeconds===a.heartSeconds&&a.heartSeconds*1000<=a.declaredTimerMs,'Couverture incohérente');
 const coverage=a.declaredTimerMs?100*c.qualifiedSeconds*1000/a.declaredTimerMs:null;
 check(coverage===null?c.coveragePercent===null:Number.isFinite(c.coveragePercent)&&Math.abs(coverage-c.coveragePercent)<1e-8,'Pourcentage divergent');
 return {files:a.files,declaredTimerMs:a.declaredTimerMs,heartSeconds:a.heartSeconds,qualifiedSeconds:c.qualifiedSeconds,coveragePercent:coverage,sourceQuality:c.qualifiedSeconds===0?'unavailable':'descriptive-only'};
}
export function buildContext(r,source,asOf){
 check(r?.schema==='R8O-history-drift-v1'&&r.archivesVerified===2&&r.indexVerified===true&&r.allFitIntegrityVerified===true&&r.primaryCountedOnce===true&&r.readOnly===true&&r.activeApplicationModified===false&&r.learningEligible===false&&r.gridChangeAuthorized===false,'Rapport non admissible');
 check(Array.isArray(source)&&source.length===3&&source.every(hash),'Empreintes absentes');
 check(r.loadHistory?.schema==='R8M-heart-exposure-v1'&&r.indexHistory?.schema==='R8N-reserve-integral-v1'&&r.driftHistory?.schema==='R8O-indoor-drift-v1'&&r.powerHistory?.schema==='R8L-indoor-power-v1','Versions incompatibles');
 check(r.loadHistory.anchor==='latest-activity-start-day'&&r.loadHistory.dayBasis==='activity-start-UTC'&&r.loadHistory.historicalThresholdsKnown===false,'Référence historique non reconnue');
 const anchor=r.loadSport?.lastDay,ageDays=day(asOf)-day(anchor);check(ageDays>=0,'Historique postérieur à la date de consultation');
 const periods={};
 for(const n of ['all','7','28','42']){
  const a=n==='all'?r.loadHistory.totals:r.loadHistory.windows[n],c=r.indexHistory.coverage[n];periods[n]={};
  for(const k of kinds){periods[n][k]={};for(const m of modes)periods[n][k][m]=row(a[k][m],c[k][m]);}
 }
 const sum=(n,key)=>kinds.reduce((s,k)=>s+modes.reduce((t,m)=>t+periods[n][k][m][key],0),0);
 check(nn(r.read?.primary)&&r.read.primary===r.loadHistory.activities&&sum('all','files')===r.read.primary,'Inventaire incomplet');
 for(const key of ['files','declaredTimerMs','heartSeconds','qualifiedSeconds'])for(const k of kinds)for(const m of modes){const a=['7','28','42','all'].map(n=>periods[n][k][m][key]);check(a.every((v,i)=>i===0||v>=a[i-1]),'Fenêtres non emboîtées');}
 const evidence={};
 for(const m of modes.filter(x=>x!=='declared-only')){
  const a=r.cadenceHistory.coarse[m],b=r.cadenceHistory.fine[m],p=r.pairHistory.coarse[m],f=r.pairHistory.fine[m],d=r.driftHistory.modes[m],w=r.powerHistory.modes[m];
  check([a.displayable,b.displayable,p.displayable,f.displayable,d.filesWithComparable,w.byDuration['3600']].every(nn),'Preuves invalides');
  check(p.displayable<=p.candidates&&f.displayable<=f.candidates&&d.filesWithComparable<=d.files&&w.byDuration['3600']<=w.files,'Comptage divergent');
  evidence[m]={cadenceGeneralGroups:a.displayable,cadenceFineGroups:b.displayable,pairedGeneral:p.displayable,pairedFine:f.displayable,indoorDriftComparableRides:d.filesWithComparable,indoorPower60MinRides:w.byDuration['3600']};
 }
 return {schema:'R9A-coach-context-v1',source:[...source],anchor,asOf,ageDays,periodBasis:'archived-anchor-not-current-calendar',currentDayAligned:ageDays===0,periods,evidence,permissions:{prescription:false,recovery:false,gridChange:false,learning:false,powerTransferToRoad:false},readOnly:true};
}
export function publicSummary(c){return {schema:c.schema,activities:kinds.reduce((n,k)=>n+modes.reduce((s,m)=>s+c.periods.all[k][m].files,0),0),ageDays:c.ageDays,currentDayAligned:c.currentDayAligned,periodBasis:c.periodBasis,evidence:c.evidence,permissions:c.permissions,readOnly:true};}
