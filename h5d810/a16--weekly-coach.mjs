// A16: prototype offline, simulation only. No writes or automatic prescription.
const M='simulation',DAY=86400000,W=7*DAY,round=x=>Math.round(x*100)/100,fail=m=>{throw Error(m)},clone=structuredClone;
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const day=t=>new Date(t).toISOString().slice(0,10);
const monday=s=>{const t=Date.parse(s+'T00:00:00Z');if(typeof s!=='string'||!Number.isFinite(t)||day(t)!==s||new Date(t).getUTCDay()!==1)fail('Lundi UTC requis');return t};
// Aggregate only fully covered sessions, exact same historical profile parameters/version.
export function summarizeWeeks(v,rows){if(v?.mode!==M||v.weeks?.length!==4||!Array.isArray(rows))fail('Volume simulé requis');const seen=new Set();for(const r of rows){if(seen.has(r.id))fail('Séance dupliquée');seen.add(r.id);if(!int(r.startMs,0,8640000000000000)||!(r.fatigue===null||int(r.fatigue,1,5))||!(r.rpe==null||int(r.rpe,0,10)))fail('Contexte séance invalide');}
 const weeks=v.weeks.map(w=>{const a=monday(w.week),rs=rows.filter(r=>r.startMs>=a&&r.startMs<a+W);const valid=rs.filter(r=>r.load?.verified&&r.load.personal?.complete&&r.load.profile&&r.load.timerSeconds===r.seconds&&int(r.seconds,1,86400));const keys=[...new Set(valid.map(r=>JSON.stringify([r.load.profile.version,r.load.profile.rest.value,r.load.profile.max.value])))];const observed=rs.filter(r=>r.load?.personal?.observedPoints!==null&&r.load?.personal?.observedPoints!==undefined);const complete=w.complete&&valid.length===rs.length&&rs.length===w.completedSessions&&keys.length<=1;
 return {week:w.week,complete,points:complete?round(valid.reduce((s,r)=>s+r.load.personal.weightedSeconds/60,0)):null,observedContribution:observed.length?round(observed.reduce((s,r)=>s+r.load.personal.weightedSeconds/60,0)):null,profileKeys:keys,missingSessions:rs.length-valid.length,highPastFatigue:rs.some(r=>r.fatigue!==null&&r.fatigue>=4),notesCount:rs.filter(r=>r.fatigue!==null).length,highRpe:rs.some(r=>r.rpe!=null&&r.rpe>=8),rpeKnown:rs.filter(r=>r.rpe!=null).length,rpePoints:w.complete&&rs.length===w.completedSessions&&rs.every(r=>r.rpe!=null&&int(r.rpeSeconds,1,86400))?round(rs.reduce((a,r)=>a+r.rpe*r.rpeSeconds/60,0)):null,recordedSeconds:w.recordedSeconds};});
 const keys=[...new Set(weeks.flatMap(w=>w.profileKeys))],known=weeks.every(w=>w.complete)&&keys.length<=1,prior=known?weeks.slice(0,3).map(w=>w.points).sort((a,b)=>a-b)[1]:null,last=weeks[3];return {weeks,known,profileChanged:keys.length>1,priorMedian:prior,deltaPercent:known&&prior>0?round((last.points/prior-1)*100):null,increase:known&&(prior>0?last.points>prior*1.2:last.points>0),highPastFatigue:last.highPastFatigue,highRpe:last.highRpe,experimental:true};}
export function createWeeklyCoach({mode,history,registry,personalLoad,detail,volume,schedule}={}){if(mode!==M||![history?.validate,registry?.inspect,registry?.original,personalLoad?.generate,detail?.analyze,volume,schedule].every(x=>typeof x==='function'))fail('Moteurs simulés requis');
 async function generate(state,input){const s=clone(state),q=clone(input);await history.validate(s);if(q?.mode!==M)fail('Simulation seulement');const end=monday(q.week);if(!int(q.asOfMs,end,8640000000000000)||q.asOfMs>=end+DAY)fail('Date de décision incompatible avec semaine');
 // Historical schedule validates all current self-reported context before use.
 schedule({...q,weeklyBaseline:null,previousDayRode:null},null);
 const p=await registry.inspect(s.base.registry), payload=s.base.common.payload,entries=[],rows=[],ranges=[],blockers=[];
 if(p.pending.length)blockers.push('Rapprochements non résolus');
 const allIds=new Set(p.groups.flatMap(g=>g.originalIds));
 for(const g of p.groups){const id=g.representative,doc=payload.sessions.find(x=>x.id===id);let startMs,elapsed,seconds;
 if(doc){startMs=doc.createdAt;elapsed=doc.elapsedSeconds;seconds=doc.actualSeconds;}else{const d=detail.analyze(await registry.original(s.base.registry,id));startMs=d.startMs;elapsed=d.elapsedSeconds;seconds=d.timerVerified?d.timerSeconds:null;}
 if(!int(startMs,0,8640000000000000)||!int(elapsed,0,86400))fail('Chronologie source invalide');
 if(startMs>=end){if(startMs<=q.asOfMs)fail('Séance de la semaine courante déjà commencée : planification initiale refusée');continue;}if(startMs+elapsed*1000>end-4*W&&startMs<end){ranges.push([startMs,startMs+elapsed*1000]);if(Math.floor((startMs-end)/W)!==Math.floor((Math.max(startMs,startMs+elapsed*1000-1)-end)/W))blockers.push('Séance franchissant une limite de semaine');}
 if(startMs<end-4*W)continue;
 const rec=s.records.filter(x=>x.body.id===id).at(-1);let load=null;
 if(rec&&JSON.stringify(rec.body.report.source.originalIds)===JSON.stringify(g.originalIds))load=await personalLoad.generate(s,id,rec.body.version);
 const notes=payload.sensations.filter(n=>g.originalIds.includes(n.id));const after=notes.filter(n=>n.phase==='after');const fatigue=after.length?Math.max(...after.map(n=>n.fatigue)):null;
 const local=payload.sessions.find(x=>g.originalIds.includes(x.id)),rpe=local&&int(local.actualSeconds,1,86400)?local.rpe:null;const done=int(seconds,1,86400);entries.push({id,date:day(startMs),status:done?'done':'unknown',actualSeconds:done?seconds:null,plannedMinutes:local?.plannedMinutes??null,distanceMeters:null});rows.push({id,startMs,seconds:done?seconds:null,load,fatigue,rpe,rpeSeconds:rpe===null?null:local.actualSeconds,rpeSource:rpe===null?null:local.id,notes:clone(notes),reportVersion:rec?.body.version??null});}
 ranges.sort((a,b)=>a[0]-b[0]);let lastEnd=-1;for(const [a,b] of ranges){if(a<lastEnd)blockers.push('Enregistrements distincts se chevauchant');lastEnd=Math.max(lastEnd,b);}
 for(const n of payload.missed){if(allIds.has(n.id))fail('Absence en conflit avec original');entries.push({id:n.id,date:n.date,status:'missed',actualSeconds:null,plannedMinutes:n.plannedMinutes,distanceMeters:null});}
 const ledger={mode:M,week:q.week,entries,completeWeeks:payload.completeWeeks.filter(w=>monday(w)<end)};
 if(blockers.length)ledger.completeWeeks=[];
 const v=volume(ledger),charge=summarizeWeeks(v,rows);let f=q.fatigue;
 if(!charge.known&&f!==4&&f!==5)f=null;else if((charge.increase||charge.highPastFatigue||charge.highRpe)&&f!==null)f=Math.max(f,3);
 const program=schedule({...q,fatigue:f,weeklyBaseline:v.baselineMinutes,previousDayRode:v.previousDayRode},null);
 return {mode:M,volume:v,charge,rows,blockers:[...new Set(blockers)],originalFatigue:q.fatigue,effectiveFatigue:f,program,activated:false,coachEligible:false,gridChangeAllowed:false,reason:blockers.length?'Historique ambigu, référence suspendue':!charge.known?'Charge incomplète ou non comparable, prudence':charge.increase||charge.highPastFatigue||charge.highRpe?'Signal descriptif de prudence':'Aucune hausse selon le seuil expérimental; récupération non prouvée'};}
 return Object.freeze({generate});}
