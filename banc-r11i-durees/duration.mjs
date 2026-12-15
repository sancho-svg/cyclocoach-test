// R11I — descriptive recorded session duration reference, not a tolerated or prescribed dose.
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {review} from '../banc-r10o-local-confirmations/bridge.mjs';
const ck=(ok,msg)=>{if(!ok)throw Error(msg)};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const kinds=['road','indoor','virtual'],epoch=631065600000,DAY=86400000;
const dayNumber=s=>{ck(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'Date invalide');const t=Date.parse(s+'T00:00:00Z');ck(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s,'Date invalide');return t/DAY};
const median=xs=>{const a=[...xs].sort((a,b)=>a-b),i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2};
function parseToken(token){
 ck(typeof token==='string'&&token.length<=4096,'Jeton invalide');const t=JSON.parse(token);
 ck(Array.isArray(t)&&t.length===6&&['coros','cyclocoach'].includes(t[0])&&hex(t[1])&&kinds.includes(t[2])&&typeof t[3]==='string','Provenance invalide');
 const k=JSON.parse(t[3]);
 ck(Array.isArray(k)&&k.length===7&&int(k[0],0,0x7fffffff)&&int(k[1],1000,DAY)&&int(k[2],1,k[1])&&k[4]===2&&int(k[5],0,254)&&k[6]===t[2],'Métadonnées de séance invalides');
 ck(int(k[3],0,300000000)||k[3]===null&&t[2]!=='road','Distance invalide');
 return {id:t[1],kind:t[2],start:epoch+k[0]*1000,end:epoch+k[0]*1000+k[1],timerMs:k[2],distanceCm:k[3],token};
}
export function durationReference(snapshot,inventory,confirmed,now){
 const asOf=localDay(now),end=dayNumber(asOf),first=end-42;
 ck(snapshot?.zone==='Europe/Paris'&&snapshot.asOf===asOf&&Array.isArray(snapshot.source)&&snapshot.source.length===3&&snapshot.source.every(hex)&&inventory?.schema==='R10H-local-inventory-v1'&&inventory.zone===snapshot.zone&&inventory.asOf===asOf&&Array.isArray(inventory.rows)&&inventory.rows.length===43&&snapshot.days&&Object.keys(snapshot.days).length===43,'Calendrier divergent');
 ck(Array.isArray(confirmed)&&new Set(confirmed).size===confirmed.length&&confirmed.every(d=>dayNumber(d)>=first&&dayNumber(d)<end),'Confirmations invalides');
 const found=new Map(),confirmedSet=new Set(confirmed);
 for(let i=0;i<43;i++){
  const date=new Date((first+i)*DAY).toISOString().slice(0,10),r=inventory.rows[i],tokens=snapshot.days[date];
  ck(r.date===date&&Array.isArray(tokens)&&int(r.overlaps,0,10000)&&tokens.length===r.overlaps&&new Set(tokens).size===tokens.length,'Inventaire quotidien divergent');
  for(const token of tokens){const p=parseToken(token);ck(p.end<=now,'Séance future ou ouverte');const a=dayNumber(localDay(p.start)),b=dayNumber(localDay(p.end-1));ck(a<=first+i&&b>=first+i&&b<=end,'Séance hors journée');
   const old=found.get(p.id);ck(!old||old.token===token,'Identité contradictoire');if(old)old.days.add(date);else found.set(p.id,{...p,days:new Set([date]),a,b});
  }
 }
 for(const p of found.values()){for(let n=Math.max(first,p.a);n<=p.b;n++)ck(p.days.has(new Date(n*DAY).toISOString().slice(0,10)),'Séance traversant minuit incomplète')}
 // Only sessions starting in the window and finishing before today. Cross-midnight counted once.
 const eligible=[...found.values()].filter(p=>p.a>=first&&p.b<end);
 const windows=[7,28,42].map(days=>{
  const rows=eligible.filter(p=>p.a>=end-days),confirmedDays=Array.from({length:days},(_,i)=>new Date((end-days+i)*DAY).toISOString().slice(0,10)).filter(d=>confirmedSet.has(d)).length;
  return {days,confirmedDays,completeCalendar:confirmedDays===days,byKind:Object.fromEntries(kinds.map(kind=>{
   const rr=rows.filter(p=>p.kind===kind),distinctDates=new Set(rr.map(p=>p.a)).size,values=rr.map(p=>p.timerMs/60000);
   // Three dates is a provisional descriptive publication threshold, not a physiological validation.
   return [kind,{sessions:rr.length,distinctDates,medianDeclaredMinutes:distinctDates>=3?median(values):null,minDeclaredMinutes:values.length?Math.min(...values):null,maxDeclaredMinutes:values.length?Math.max(...values):null,totalDeclaredMinutes:values.length?values.reduce((s,n)=>s+n,0):null}];
  }))};
 });
 return {schema:'R11I-duration-reference-v1',asOf,source:'R10O-verified-catalog-tokens',timeBasis:'declared-FIT-timer-not-strict-reconstruction',sampleIncompletePossible:true,distinctDateThresholdExperimental:true,windows,uniqueSessionsInWindow:eligible.length,crossMidnightCountedOnce:true,todayExcluded:true,toleranceEstablished:false,fitnessEstimated:false,recoveryEstimated:false,activePrescription:false,persisted:false};
}
export function fromVerifiedGroup(s,now){
 ck(s?.report?.verified===true&&s.report.contextVerified===true&&s.report.historyReadOnly===true&&s.date===localDay(now),'Contexte non vérifié');
 const v=review(s.calendar);
 ck(JSON.stringify(v.rec.valid)===JSON.stringify(s.valid)&&v.report.activities===s.report.activities,'Confirmations divergentes');
 return durationReference(s.calendar.snapshot,s.calendar.inv,v.rec.valid,now);
}
export function publicDuration(r){
 ck(r?.schema==='R11I-duration-reference-v1'&&r.activePrescription===false,'Référence invalide');
 return {durationReferenceRead:true,durationWindows:r.windows.length,recordedDurationReferenceAvailable:r.windows.some(w=>kinds.some(k=>w.byKind[k].medianDeclaredMinutes!==null)),declaredTimerOnly:true,durationToleranceEstablished:false,individualDurationPrescribed:false,privateDurationValuesExported:false};
}
