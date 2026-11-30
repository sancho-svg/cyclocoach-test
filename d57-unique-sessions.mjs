import {consolidate} from './d57-consolidation.mjs';
// Pure projection: never write to the original records or link store.
export function uniqueSessions(rows, links=[]){
 const byId=new Map();
 for(const row of rows){if(!row.id||byId.has(row.id))throw Error('Identifiant FIT absent ou dupliqué');byId.set(row.id,row);}
 const used=new Set(), sessions=[];
 for(const link of links){
  const a=byId.get(link.a),b=byId.get(link.b);
  if(!a||!b||used.has(link.a)||used.has(link.b))throw Error('Lien absent ou conflictuel');
  const merged=consolidate(a,b,link);
  used.add(a.id);used.add(b.id);
  sessions.push({kind:'consolidated',originalIds:merged.originalIds,date:a.report.date < b.report.date?a.report.date:b.report.date,consolidated:merged});
 }
 for(const row of rows)if(!used.has(row.id))sessions.push({kind:'single',originalIds:[row.id],date:row.report.date,report:structuredClone(row.report)});
 sessions.sort((a,b)=>String(a.date).localeCompare(String(b.date))||a.originalIds[0].localeCompare(b.originalIds[0]));
 return {fileCount:rows.length,sessionCount:sessions.length,pairCount:links.length,sessions};
}
