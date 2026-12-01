import {recoveryOverview} from './d57-session-recovery.mjs';
import {coachReports} from './d57-session-coach.mjs';
import {loadOverview} from './d57-wellness.mjs';
import {uniqueSessions} from './d57-unique-sessions.mjs';
const DAY=86400000;
const iso=t=>new Date(t).toISOString();
export function compareAt(rows,links,profile,t){
 const at=iso(t), r=recoveryOverview(rows,links,profile,at), c=loadOverview(coachReports(rows,links,profile,at),at);
 const keys=['rides','minutes','covered','points','coverage'];
 const equal=c.every((w,i)=>keys.every(k=>typeof w[k]==='number'&&typeof r.windows[i][k]==='number'?Math.abs(w[k]-r.windows[i][k])<1e-7:w[k]===r.windows[i][k]));
 const baseline=c.slice(1).filter(w=>w.rides>=2&&w.coverage>=.8&&w.points!==null);
 const coachReference=baseline.length>=2?baseline.reduce((a,w)=>a+w.points,0)/baseline.length:null;
 const elevated=coachReference>0&&c[0].coverage>=.8&&c[0].points>coachReference*1.35;
 return {instant:at,points:r.windows.map(w=>w.points),seances:r.windows.map(w=>w.rides),couverture:r.windows.map(w=>w.coverage===null?null:Math.round(w.coverage*1000)/10),reference:r.reference,semainesReference:r.windows.slice(1).filter(w=>w.rides>=2&&w.coverage>=.8&&w.points!==null).map(w=>w.week),referenceCoach:coachReference,chargeElevee:r.elevated,accordCoach:equal&&r.reference===coachReference&&r.elevated===elevated};
}
export function events(rows,links,profile,start,end){
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start>25*3600000)throw Error('Période invalide');
 const byId=new Map(rows.map(r=>[r.id,r.report])), p=uniqueSessions(rows,links), map=new Map();
 for(const s of p.sessions){const finish=Math.max(...s.originalIds.map(id=>{const r=byId.get(id),d=r.summary.elapsed,sec=r.summary.seconds;return Date.parse(r.date)+1000*(Number.isFinite(d)&&d>=sec?d:sec)})); if(!Number.isFinite(finish))continue;
 for(let k=0;k<=4;k++){const t=Math.ceil(finish+k*7*DAY);if(t<=start||t>=end)continue;const a=map.get(t)??[];a.push({debut:s.date,fin:iso(finish),passage:k===0?'séance terminée':k===4?'sortie de la fenêtre 28 jours':`passage à ${k*7} jours`});map.set(t,a);}}
 const first=compareAt(rows,links,profile,start), changes=[];let before=first;
 for(const [t,causes] of [...map].sort((a,b)=>a[0]-b[0])){const after=compareAt(rows,links,profile,t);changes.push({causes,avant:before,apres:after});before=after;}
 return {debut:first,changements:changes,fin:compareAt(rows,links,profile,end-1)};
}
export function matches(snapshot,points,ref){return snapshot.points.every((v,i)=>v===points[i])&&Number.isFinite(snapshot.reference)&&Math.abs(snapshot.reference-ref)<.011;}
