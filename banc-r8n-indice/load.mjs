// R8M: retrospective heart-rate exposure; no readiness score or prescription.
const modes=['strict','provisional-interior','conditional-candidate','declared-only'];
const kinds=['road','indoor','virtual'];
export const zones=['belowRest','under50','50to60','60to70','70to80','80to90','90to100','aboveMax'];
const check=(x,m)=>{if(!x)throw Error(m)};
const int=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
export function validateProfile(p){check(p&&[p.rest,p.threshold,p.max].every(x=>int(x,35,220))&&p.rest<p.threshold&&p.threshold<=p.max,'Profil cardiaque historique absent ou invalide');return {rest:p.rest,threshold:p.threshold,max:p.max};}
export function zone(a,b,p){
 if(!int(a,35,220)||!int(b,35,220))return null;
 const sum=a+b,base=2*p.rest,span=2*(p.max-p.rest),n=sum-base;
 if(n<0)return 'belowRest';if(n>span)return 'aboveMax';
 for(const [limit,k] of [[50,'under50'],[60,'50to60'],[70,'60to70'],[80,'70to80'],[90,'80to90']])if(n*100<span*limit)return k;
 return '90to100';
}
const blank=()=>({reserveNumerator:0,inRangeSeconds:0,files:0,filesWithHeart:0,declaredTimerMs:0,observedSeconds:0,heartSeconds:0,atOrAboveThresholdSeconds:0,zoneSeconds:Object.fromEntries(zones.map(z=>[z,0]))});
const matrix=()=>Object.fromEntries(kinds.map(k=>[k,Object.fromEntries(modes.map(m=>[m,blank()]))]));
export const createLoad=()=>({seen:new Set(),entries:[],profile:null});
export function analyzeHeart(messages,gate,ordered,p,{active=()=>true}={}){
 validateProfile(p);check(modes.includes(gate.mode)&&Array.isArray(gate.windows),'Mode inconnu');
 const s=messages.filter(x=>x.global===18);check(s.length===1,'Session unique requise');
 const f=s[0].fields,start=f[2],elapsed=f[7],timer=f[8];check(int(start,0,0x7fffffff)&&int(elapsed,1000,86400000)&&int(timer,1,elapsed),'Durée invalide');
 let prev=start,windowSeconds=0;for(const w of gate.windows){check(w.length===2&&int(w[0],start,start+elapsed/1000)&&int(w[1],w[0]+1,start+elapsed/1000)&&w[0]>=prev,'Fenêtre incohérente');prev=w[1];windowSeconds+=w[1]-w[0];}check(windowSeconds*1000<=timer&&(gate.mode!=='declared-only'||windowSeconds===0),'Fenêtres hors durée');
 const day=Math.floor((start+631065600)/86400),r=blank();r.files=1;r.declaredTimerMs=timer;check(active(),'Interruption');
 if(!ordered||!gate.windows.length)return {day,result:r};
 const rows=messages.filter(x=>x.global===20).map(x=>x.fields),counts=new Map();
 let last=-Infinity;for(const a of rows){let t=a[253];if(!Number.isInteger(t))continue;if(t<last)return {day,result:r};last=t;counts.set(t,(counts.get(t)??0)+1);}
 let wi=0;
 for(let i=0;i<rows.length-1;i++){
  if(i%4096===0)check(active(),'Interruption');
  const a=rows[i],b=rows[i+1],t=a[253],u=b[253];if(!Number.isSafeInteger(t)||u-t!==1||counts.get(t)!==1||counts.get(u)!==1)continue;
  while(wi<gate.windows.length&&gate.windows[wi][1]<=t)wi++;
  const w=gate.windows[wi];if(!w||t<w[0]||u>w[1])continue;
  r.observedSeconds++;
  const z=zone(a[3],b[3],p);if(z===null)continue;r.heartSeconds++;r.zoneSeconds[z]++;
  if(z!=='belowRest'&&z!=='aboveMax'){r.inRangeSeconds++;r.reserveNumerator+=a[3]+b[3]-2*p.rest;}
  if(a[3]+b[3]>=2*p.threshold)r.atOrAboveThresholdSeconds++;
 }
 r.filesWithHeart=r.heartSeconds>0?1:0;check(active(),'Interruption');
 check(r.observedSeconds<=windowSeconds&&r.heartSeconds<=r.observedSeconds&&Object.values(r.zoneSeconds).reduce((a,b)=>a+b,0)===r.heartSeconds,'Durée cardiaque incohérente');return {day,result:r};
}
export function observeLoad(h,m,kind,id,gate,ordered,active=()=>true){
 check(kinds.includes(kind)&&!h.seen.has(id)&&h.profile,'Provenance ou profil invalide');h.seen.add(id);
 h.entries.push({kind,mode:gate.mode,...analyzeHeart(m,gate,ordered,h.profile,{active})});
}
function accumulate(entries){const out=matrix();for(const e of entries){const t=out[e.kind][e.mode],r=e.result;for(const k of ['files','filesWithHeart','declaredTimerMs','observedSeconds','heartSeconds','atOrAboveThresholdSeconds','reserveNumerator','inRangeSeconds'])t[k]+=r[k];for(const z of zones)t.zoneSeconds[z]+=r.zoneSeconds[z];}return out;}
export function finishLoad(h,timing){
 const all=accumulate(h.entries),last=h.entries.length?Math.max(...h.entries.map(x=>x.day)):null,windows={};
 for(const n of [7,28,42])windows[n]=accumulate(last===null?[]:h.entries.filter(x=>x.day>=last-n+1&&x.day<=last));
 for(const k of kinds)for(const m of modes){const a=all[k][m],q=timing[k][m];check(a.files===q.files&&a.declaredTimerMs===q.declaredTimerMs&&a.observedSeconds===q.seconds.observed&&a.heartSeconds===q.seconds.heart,'Divergence avec R8H');}
 const summary={schema:'R8M-heart-exposure-v1',activities:h.entries.length,referenceProfileAvailable:true,reference:'archived-current-profile-retrospective',dayBasis:'activity-start-UTC',anchor:'latest-activity-start-day',zoneBasis:'mean-of-two-endpoints-percent-heart-rate-reserve',historicalThresholdsKnown:false,loadScoreEstimated:false,recoveryEstimated:false,learningEligible:false,totals:all,windows};
 const sport={profile:h.profile,lastDay:last===null?null:new Date(last*86400000).toISOString().slice(0,10)};
 return {summary,sport};
}

// Index local : intégrale linéaire de la fraction de réserve cardiaque.
// Valeurs hors référence non imputées, aucune extrapolation au temps manquant.
export function score(a,p){
 validateProfile(p);
 const span=2*(p.max-p.rest),n=a.reserveNumerator,s=a.inRangeSeconds;
 check(Number.isSafeInteger(n)&&Number.isSafeInteger(s)&&s>=0&&n>=0&&n<=span*s,'Intégrale incohérente');
 check(s===a.heartSeconds-a.zoneSeconds.belowRest-a.zoneSeconds.aboveMax&&s*1000<=a.declaredTimerMs,'Couverture incohérente');
 return {equivalentMinutes:s?n/span/60:null,meanReservePercent:s?100*n/(span*s):null,qualifiedSeconds:s,excludedOutsideReferenceSeconds:a.heartSeconds-s,coveragePercent:a.declaredTimerMs?100*s*1000/a.declaredTimerMs:null};
}
export function finishIndex(h,timing){
 const r=finishLoad(h,timing),privateTables={},coverage={};
 for(const [label,table] of [['all',r.summary.totals],...Object.entries(r.summary.windows)]){
  privateTables[label]={};coverage[label]={};
  for(const k of kinds){privateTables[label][k]={};coverage[label][k]={};
   for(const m of modes){const a=table[k][m],v=score(a,h.profile);
    privateTables[label][k][m]=v;
    coverage[label][k][m]={files:a.files,qualifiedSeconds:v.qualifiedSeconds,excludedOutsideReferenceSeconds:v.excludedOutsideReferenceSeconds,coveragePercent:v.coveragePercent};
    delete a.reserveNumerator;delete a.inRangeSeconds;
   }
  }
 }
 return {...r,index:{schema:'R8N-reserve-integral-v1',method:'linear-HRR-integral-qualified-seconds-only',coverage,extrapolated:false,clinicalScore:false,recoveryEstimated:false,learningEligible:false},indexSport:privateTables};
}
export function publicReport(r){const {sports,pairSports,powerSport,loadSport,indexSport,...safe}=r;return safe;}
const fmt=x=>x===null?'indisponible':x.toFixed(2);
export function lines(r){const out=['Indice descriptif : minutes équivalentes à 100 % de la réserve cardiaque. Somme des fractions de réserve par seconde, sans estimation des secondes manquantes. Ce n’est ni un TRIMP validé ni un score de récupération. Profil sauvegardé, référence rétrospective.','Dernier jour enregistré : '+r.loadSport.lastDay];
 for(const [label,table] of Object.entries(r.indexSport)){out.push('',label==='all'?'Historique entier':label+' jours');for(const k of kinds)for(const m of modes){const a=table[k][m],c=r.indexHistory.coverage[label][k][m];if(!c.files)continue;out.push(k+' | '+m+' | '+c.files+' séances','Indice : '+fmt(a.equivalentMinutes)+' min équiv. | réserve moyenne : '+fmt(a.meanReservePercent)+' % | couverture : '+fmt(a.coveragePercent)+' %');}}
 return out.join('\n')+'\n\n'+JSON.stringify(publicReport(r),null,2);
}
