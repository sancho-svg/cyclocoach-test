import {sessionCardiac} from './d57-session-cardiac.mjs';
import {adaptive} from './d57-wellness.mjs';
import {weeklyPlans} from './d57-next.mjs';
import {grid} from './d57-sport.mjs';
// Read-only adapter for the existing coach. No virtual GPS or slope evidence.
export function coachReports(rows,links,profile,now){
 const t=Date.parse(now);if(!Number.isFinite(t))throw Error('Date invalide');
 const byId=new Map(rows.map(r=>[r.id,r.report]));
 return sessionCardiac(rows,links,profile).sessions.flatMap(s=>{
  const start=Date.parse(s.date), seconds=s.physiology.seconds;
  const end=Math.max(...s.originalIds.map(id=>{const r=byId.get(id),d=r.summary.elapsed;return Date.parse(r.date)+1000*(Number.isFinite(d)&&d>=r.summary.seconds?d:r.summary.seconds)}));
  if(!Number.isFinite(start)||!Number.isFinite(end)||end>t||!(seconds>0))return [];
  const p=s.physiology;
  if(s.kind==='single')return [{...s.report,summary:{...s.report.summary,elapsed:(end-start)/1000},cardiac:p.cardiac}];
  const m=s.consolidated.metrics;
  return [{date:s.date,activity:{type:'virtual'},summary:{seconds,elapsed:(end-start)/1000,km:m.km.value,gain:m.virtualGain.value,speed:m.speed.value,hr:p.hr,maxHr:p.maxHr,cadence:m.cadence.value},cardiac:p.cardiac}];
 });
}
export function sessionPrescription(rows,links,options,wellness){return adaptive(coachReports(rows,links,options.profile,options.now),options,wellness)}
export function sessionWeeklyPlans(rows,links,dates,availability,profile,now=new Date(),wellness,targets=grid){return weeklyPlans(coachReports(rows,links,profile,now.toISOString()),dates,availability,profile,now,wellness,targets)}
