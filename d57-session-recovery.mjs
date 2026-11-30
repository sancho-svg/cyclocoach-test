import {sessionCardiac} from './d57-session-cardiac.mjs';
const hour=3600000, day=24*hour;
// Projection for the existing recovery rules; no new physiological model.
export function recoveryOverview(rows,links,profile,now){
 const t=Date.parse(now);if(!Number.isFinite(t))throw Error('Date invalide');
 const p=sessionCardiac(rows,links,profile), byId=new Map(rows.map(r=>[r.id,r]));
 const sessions=p.sessions.map(s=>{
 const seconds=s.physiology.seconds, start=Date.parse(s.date);
 const ends=s.originalIds.map(id=>{const r=byId.get(id).report;const d=r.summary.elapsed;return Date.parse(r.date)+1000*(Number.isFinite(d)&&d>=r.summary.seconds?d:r.summary.seconds);});
 const end=Math.max(...ends), c=s.physiology.cardiac;
 return {originalIds:s.originalIds,start,end,seconds,charge:s.physiology.charge,covered:c?.validSeconds??0,hard:c?c.zones.slice(3).reduce((a,z)=>a+z.seconds,0)/c.validSeconds>=.15:false};
 }).filter(s=>Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.end<=t&&Number.isFinite(s.seconds)&&s.seconds>0).sort((a,b)=>b.end-a.end);
 const windows=Array.from({length:4},(_,i)=>({week:i,rides:0,minutes:0,covered:0,points:0,unknown:0,hardCount:0}));
 for(const s of sessions){const w=windows[Math.floor((t-s.end)/(7*day))];if(!w)continue;w.rides++;w.minutes+=s.seconds/60;w.covered+=s.covered/60;w.points+=s.charge??0;w.unknown+=Number(s.charge===null);w.hardCount+=Number(s.hard);}
 for(const w of windows){w.coverage=w.minutes?Math.min(1,w.covered/w.minutes):null;w.points=w.covered?Math.round(w.points):null;}
 const last=sessions[0]??null,since=last?(t-last.end)/hour:null;
 const recentLoad=!!last&&(since<8||(since<24&&(last.hard||last.seconds>=10800||(last.charge===null&&last.seconds>=7200)))||(since<16&&last.seconds>=7200));
 const baseline=windows.slice(1).filter(w=>w.rides>=2&&w.coverage>=.8&&w.points!==null),reference=baseline.length>=2?baseline.reduce((a,w)=>a+w.points,0)/baseline.length:null;
 return {fileCount:p.fileCount,sessionCount:p.sessionCount,completedCount:sessions.length,windows,last,since,recentLoad,reference,elevated:reference>0&&windows[0].coverage>=.8&&windows[0].points>reference*1.35};
}
