import {localDay} from '../banc-r10h-local-calendar/local.mjs';
import {summarizeLocal} from '../banc-r10i-local-load/partition.mjs';
function allocateTimer(messages,gate,partition){
 const ck=(v,m)=>{if(!v)throw Error(m)},epoch=631065600000;
 const sessions=messages.filter(x=>x.global===18);ck(sessions.length===1,'Session unique requise');
 const f=sessions[0].fields,start=f[2],elapsed=f[7],timer=f[8],valid=n=>Number.isSafeInteger(n);
 ck(valid(start)&&start>=0&&start<=0x7fffffff&&valid(elapsed)&&elapsed>=1000&&elapsed<=86400000&&valid(timer)&&timer>0&&timer<=elapsed&&timer===partition.result.declaredTimerMs,'Durée divergente');
 ck(['strict','provisional-interior','conditional-candidate','declared-only'].includes(gate.mode)&&Array.isArray(gate.windows),'Mode invalide');
 const a=epoch+start*1000,b=a+elapsed,first=localDay(a),last=localDay(b-1),days=[];
 for(let n=Date.parse(first+'T00:00:00Z');n<=Date.parse(last+'T00:00:00Z');n+=86400000)days.push({date:new Date(n).toISOString().slice(0,10),timerMs:0,qualifiedSeconds:0,observedSeconds:0,reserveNumerator:0});
 const map=new Map(days.map(d=>[d.date,d]));let sum=0,prev=start;
 for(const w of gate.windows){ck(Array.isArray(w)&&w.length===2&&w.every(valid)&&w[0]>=prev&&w[1]>w[0]&&w[1]<=start+elapsed/1000,'Fenêtre incohérente');prev=w[1];sum+=(w[1]-w[0])*1000}
 ck(sum<=timer&&(gate.mode!=='declared-only'||sum===0),'Chronomètre incohérent');
 const exact=days.length===1||(gate.mode==='strict'&&sum===timer);
 if(days.length===1)days[0].timerMs=timer;
 else if(exact){for(const [lo,hi] of gate.windows){let p=epoch+lo*1000,end=epoch+hi*1000;while(p<end){let q=Math.min(end,(Math.floor(p/3600000)+1)*3600000),d=map.get(localDay(p));ck(d,'Fenêtre hors calendrier');d.timerMs+=q-p;p=q}}}
 else for(const d of days)d.timerMs=null;
 const seen=new Set();for(const p of partition.parts){const d=map.get(p.date);ck(d&&!seen.has(p.date),'Mesure hors séance');seen.add(p.date);d.qualifiedSeconds=p.inRangeSeconds;d.observedSeconds=p.observedSeconds;d.reserveNumerator=p.reserveNumerator;}
 for(const d of days)ck(d.timerMs===null||d.observedSeconds*1000<=d.timerMs,'Mesures hors durée locale');
 ck(!exact||days.reduce((s,d)=>s+d.timerMs,0)===timer,'Somme du chronomètre divergente');
 return {days,exact,declaredTimerMs:timer,mode:gate.mode,extrapolated:false};
}
function summarizeCoverage(entries,inventory,profile){
 const ck=(v,m)=>{if(!v)throw Error(m)};
 const original=summarizeLocal(entries,inventory,profile),rows=original.rows.map(r=>({...r,coverageGroups:{},sessionsSeen:0}));
 const map=new Map(rows.map(r=>[r.date,r])),span=2*(profile.max-profile.rest);let exactSessions=0;
 for(const e of entries){const t=e.timer;ck(t&&t.mode===e.mode&&t.declaredTimerMs===e.reference.result.declaredTimerMs&&!t.extrapolated&&Array.isArray(t.days)&&t.days.length>=1&&t.days.length<=3,'Provenance chronomètre divergente');
  if(t.exact){ck(t.days.every(d=>Number.isSafeInteger(d.timerMs)&&d.timerMs>=0)&&t.days.reduce((s,d)=>s+d.timerMs,0)===t.declaredTimerMs,'Durée non conservée');exactSessions++}else ck(t.days.every(d=>d.timerMs===null),'Durée non qualifiée');
  const seen=new Set();for(const d of t.days){ck(!seen.has(d.date),'Jour dupliqué');seen.add(d.date);const p=e.partition.parts.find(x=>x.date===d.date);ck(d.qualifiedSeconds===(p?.inRangeSeconds??0)&&d.observedSeconds===(p?.observedSeconds??0)&&d.reserveNumerator===(p?.reserveNumerator??0),'Mesures divergentes');
   const r=map.get(d.date);if(!r){ck(d.date<rows[0].date,'Jour futur');continue}r.sessionsSeen++;
   const g=r.coverageGroups[e.kind+'/'+e.mode]??={sessions:0,unknownTimers:0,knownTimerMs:0,qualifiedSeconds:0,observedSeconds:0,reserveNumerator:0};
   g.sessions++;if(d.timerMs===null)g.unknownTimers++;else g.knownTimerMs+=d.timerMs;g.qualifiedSeconds+=d.qualifiedSeconds;g.observedSeconds+=d.observedSeconds;g.reserveNumerator+=d.reserveNumerator;
  }ck(e.partition.parts.every(p=>seen.has(p.date)),'Jour mesuré absent');
 }
 for(const r of rows){ck(r.sessionsSeen===r.overlaps,'Inventaire quotidien divergent');for(const [k,g] of Object.entries(r.coverageGroups)){const p=r.groups[k];ck(g.qualifiedSeconds===(p?.inRangeSeconds??0)&&g.observedSeconds===(p?.observedSeconds??0)&&g.reserveNumerator===(p?.reserveNumerator??0),'Agrégat divergent');
  g.timerMs=g.unknownTimers?null:g.knownTimerMs;g.coverage=g.timerMs>0?100*g.qualifiedSeconds*1000/g.timerMs:null;ck(g.timerMs===null||g.observedSeconds*1000<=g.timerMs,'Couverture impossible');g.equivalentMinutes=g.qualifiedSeconds?g.reserveNumerator/span/60:null;g.integralStrict=k.endsWith('/strict')&&g.timerMs!==null&&g.qualifiedSeconds*1000===g.timerMs;}
  r.timerKnown=r.sessionsSeen>0&&Object.values(r.coverageGroups).every(g=>g.timerMs!==null);
  r.integralStrict=r.timerKnown&&Object.values(r.coverageGroups).every(g=>g.integralStrict);
 }
 return {...original,rows,exactSessions,unknownSessions:entries.length-exactSessions,confirmedDays:0,coveragePerDayKnown:rows.every(r=>!r.sessionsSeen||r.timerKnown),activePrescription:false};
}
export {allocateTimer,summarizeCoverage};
