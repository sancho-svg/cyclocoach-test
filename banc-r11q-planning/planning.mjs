// R11Q: provisional scheduling slots, not future exercise prescriptions or clearance.
import {availabilityView} from '../banc-r11n-disponibilites/availability.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const DAY=86400000,ck=(x,m)=>{if(!x)throw Error(m)};
const day=s=>{ck(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'Date invalide');const t=Date.parse(s+'T00:00:00Z');ck(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s,'Date invalide');return t/DAY};
export function planSlots(ledger,trend,now){
 const view=availabilityView(ledger,now),today=day(localDay(now)),monday=day(view.monday);
 ck(trend?.schema==='R10N-local-trends-v1'&&trend.zone==='Europe/Paris'&&trend.cyclingOnly===true&&trend.imputed===false&&trend.activePrescription===false&&Array.isArray(trend.rows)&&trend.rows.length===43,'Historique non admissible');
 for(let i=0;i<43;i++){const r=trend.rows[i];ck(day(r.date)===today-42+i&&Number.isSafeInteger(r.recordedSessions)&&r.recordedSessions>=0,'Calendrier historique divergent')}
 const count=(a,b)=>trend.rows.filter(r=>day(r.date)>=a&&day(r.date)<=b&&r.recordedSessions>0).length;
 // Provisional engineering rule: use recorded days, not assumed recovery or complete training load.
 // Up to three separated opportunities per civil week; no forced catch-up or progression.
 const prior28=count(today-28,today-1),cap=Math.min(3,Math.floor(prior28/4));
 const already=count(monday,today),todayRecorded=count(today,today)>0;
 const candidates=view.days.filter(d=>d.editable&&d.status==='available'&&!(d.today&&todayRecorded)&&!(d.today&&count(today-1,today-1)>0)&&!(day(d.date)===today+1&&todayRecorded));
 let best=[],bestScore=-Infinity;
 // Horizon at most 14 dates, exhaustive bounded enumeration. Maximize number of opportunities,
 // then spread them; ties select earlier dates. Never infer future fatigue.
 const n=candidates.length;
 for(let mask=0;mask<2**n;mask++){
  let selected=[],weeks=[already,0],ok=true;
  for(let i=0;i<n;i++)if(mask&(1<<i)){
   const d=candidates[i],k=day(d.date);if(weeks[d.week]>=cap||selected.length&&k-day(selected.at(-1).date)<2){ok=false;break}
   weeks[d.week]++;selected.push(d);
  }
  if(!ok)continue;
  const gaps=selected.slice(1).map((d,i)=>Math.min(4,day(d.date)-day(selected[i].date)));
  const score=selected.length*1000+gaps.reduce((a,b)=>a+b,0)*10-selected.reduce((a,d)=>a+day(d.date)-today,0)/100;
  if(score>bestScore){bestScore=score;best=selected}
 }
 const chosen=new Set(best.map(d=>d.date));
 const rows=view.days.map(d=>({...d,slot:!d.editable?'past':d.today&&todayRecorded?'already-recorded':d.status!=='available'?d.status:chosen.has(d.date)?'candidate':'available-not-selected',candidate:null,minutes:null,requiresDayReview:true}));
 return {schema:'R11Q-planning-preview-v1',asOf:view.asOf,rows,weeklyCap:cap,recordedDaysPrior28:prior28,plannedSlots:best.length,experimentalSpacingDays:2,engineeringRuleNotPhysiological:true,historyMayBeIncomplete:true,noCatchUp:true,confirmedRestInferred:false,futureFeelingsInferred:false,fitnessEstimated:false,activePrescription:false,persisted:false};
}
export function fromVerifiedPlanning(state,ledger,now){
 ck(state?.report?.verified===true&&state.report.contextVerified===true&&state.report.historyReadOnly===true&&state.date===localDay(now),'Contexte à relire');
 return planSlots(ledger,state.trend,now);
}
export function publicPlanning(p){
 ck(p?.schema==='R11Q-planning-preview-v1'&&p.activePrescription===false,'Aperçu invalide');
 return {planningEvaluated:true,plannedSlots:p.plannedSlots,planningDatesExported:false,planningPrescribed:false,futureFeelingsInferred:false,confirmedRestInferred:false};
}
