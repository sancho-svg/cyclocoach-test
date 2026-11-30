import {uniqueSessions} from './d57-unique-sessions.mjs';
import {totals,calendarTotals} from './d57-history-totals.mjs';
import {elevationTotals,elevationPeriods} from './d57-elevation-totals.mjs';
import {activityType} from './d57-scopes.mjs';
export function sessionTotals(rows,links=[]){
 const p=uniqueSessions(rows,links);
 const reports=p.sessions.map(s=>{
  if(s.kind==='single')return s.report;
  const m=s.consolidated.metrics;
  return {date:s.date,activity:{type:'virtual'},summary:{km:m.km.value,seconds:m.seconds.value,gain:m.virtualGain.value,source:m.km.distanceSource??null}};
 });
 if(reports.some(r=>!r.date||!Number.isFinite(Date.parse(r.date))))throw Error('Date de séance invalide');
 const types=['road','indoor','virtual','unknown'];
 const global=totals(reports);
 // Do not expose a mixed elevation total as road elevation.
 delete global.gain;
 return {fileCount:p.fileCount,sessionCount:p.sessionCount,pairCount:p.pairCount,global,byType:Object.fromEntries(types.map(t=>[t,totals(reports.filter(r=>activityType(r)===t))])),elevation:elevationTotals(reports),periods:Object.fromEntries(['month','quarter','year'].map(u=>[u,{totals:calendarTotals(reports,u),elevation:elevationPeriods(reports,u)}]))};
}
