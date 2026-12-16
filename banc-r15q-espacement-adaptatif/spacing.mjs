// R15Q — experimental alternative for adjacent easy days, not a prescription.
// Preserve the current planner; require repeated observations, never infer future recovery.
import {previewSpecialAwareCalendar} from '../banc-r15d-repos-rendezvous/special.mjs';
import {planSlots} from '../banc-r11q-planning/planning.mjs';
import {reviewWellbeing} from '../banc-r14k-recuperation-journal/wellbeing.mjs';
import {anticipateRecovery} from '../banc-r15b-charge-previsionnelle/forecast.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const DAY=86400000,ck=(x,m)=>{if(!x)throw Error(m)},finite=x=>Number.isFinite(x)&&x>=0;
const day=s=>{ck(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'invalid-day');const n=Date.parse(s+'T00:00:00Z');ck(Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s,'invalid-day');return n/DAY};
const favorable=f=>f?.fatigue==='low'&&f.legs==='fresh'&&f.sleep==='good'&&f.stress==='low'&&f.health==='usual';
export function examineConsecutiveDays({mode,input,forecast}={}){
 ck(mode==='simulation'&&input?.mode==='simulation'&&Array.isArray(forecast)&&forecast.length>=2&&forecast.length<=3,'simulation-required');
 ck(!input.forecast||Array.isArray(input.forecast)&&input.forecast.length===0,'external-forecast-not-qualified');
 const now=input.now,today=day(localDay(now)),trend=input.state.trend;
 const base=previewSpecialAwareCalendar({...input,forecast:[]}),original=planSlots(input.availability,trend,now);
 const result={schema:'R15Q-adjacent-alternative-v1',status:'deferred',reason:null,alternative:null,base,simulation:true,activePrescription:false,exerciseClearance:false,actualRecoveryEstimated:false,futureRecoveryInferred:false,persisted:false,engineeringRuleNotPhysiological:true};
 const block=reason=>({...result,reason});
 const dates=new Set(),ids=new Set();
 const bs=[...forecast].sort((a,b)=>a.date.localeCompare(b.date));
 for(let i=0;i<bs.length;i++){const b=bs[i],n=day(b.date);ck(n>=today&&(!i||n===day(bs[i-1].date)+1)&&!dates.has(b.date)&&!ids.has(b.planId)&&typeof b.planId==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(b.planId)&&b.source==='simulation-fixture'&&b.basis==='heart-reserve-equivalent-minutes-per-day'&&['easy','moderate','demanding'].includes(b.intensity)&&finite(b.upper)&&b.upper>0&&b.upper<=1440,'invalid-budget-sequence');dates.add(b.date);ids.add(b.planId)}
 if(bs.some(b=>b.intensity!=='easy'))return block('not-easy-only');
 const rows=base.rows;
 if(bs.some(b=>!rows.some(r=>r.date===b.date&&r.editable&&r.status==='available'&&['candidate','available-not-selected'].includes(r.slot)&&!r.appointment&&!r.reservation)))return block('calendar-protection');
 if(base.summary.caution!=='no-reported-alert'||!favorable(reviewWellbeing({mode,journal:input.journal,now}).feel))return block('current-context-not-qualified');
 const closed=trend.rows.slice(0,42),known=r=>r.closed===true&&finite(r.strictLower)&&finite(r.strictUpper)&&r.strictLower<=r.strictUpper;
 if(!closed.every(known)||base.summary.historyCompleteForPilot!==true)return block('history-incomplete');
 const active=closed.slice(0,39).filter(r=>r.recordedSessions>0);
 const mean=active.length>=4?active.reduce((a,r)=>a+r.strictLower,0)/active.length:0;
 if(mean<=0||bs.some(b=>b.upper>mean)||bs.reduce((s,b)=>s+b.upper,0)>2*mean)return block('conditional-budget-too-high');
 // Repeated low-load sequences with favorable next-calendar-day reports.
 // This is a conservative experimental screen, not proof of assimilation.
 const feelings=new Map(input.journal.records.map(r=>[r.date,r.feel]));
 let observed=0;
 for(let i=0;i+bs.length<39;){
  const seq=closed.slice(i,i+bs.length);
  if(seq.every((r,j)=>r.recordedSessions>0&&r.strictLower>=bs[j].upper&&r.strictUpper<=mean&&favorable(feelings.get(closed[i+j+1].date)))){
   observed++;i+=bs.length+1;
  }else i++;
 }
 if(observed<2)return block('repeat-evidence-insufficient');
 const changed=rows.map(r=>dates.has(r.date)?{...r,slot:'candidate',decision:'session-opportunity',requiresDayReview:true}:r);
 const first=day(bs[0].date),last=day(bs.at(-1).date);
 if(changed.some(r=>r.slot==='candidate'&&!dates.has(r.date)&&[first-1,last+1].includes(day(r.date))))return block('adjacent-outside-sequence');
 const monday=day(original.rows[0].date);
 for(let week=0;week<2;week++){
  const a=monday+7*week,b=a+7;
  const performed=trend.rows.filter(r=>day(r.date)>=a&&day(r.date)<b&&r.recordedSessions>0).length;
  const planned=changed.filter(r=>r.week===week&&r.slot==='candidate').length;
  if(performed+planned>original.weeklyCap)return block('experimental-weekly-cap');
 }
 const plannedSlots=changed.filter(r=>r.slot==='candidate').length;
 const reviewed=anticipateRecovery({mode,now,trend,forecast:bs,planning:{restModel:base.summary.restModel,simulation:true,activePrescription:false,asOf:localDay(now),rows:changed,plannedSlots,removedCandidates:0}});
 if(reviewed.rows.some(r=>dates.has(r.date)&&r.slot!=='candidate'))return block('forecast-recovery-protection');
 return {...result,status:'alternative-only',reason:'repeated-observations-and-low-budget-fixture',alternative:{rows:reviewed.rows,plannedSlots:reviewed.plannedSlots,observedSequences:observed,requiresReviewEachDay:true,noObligationToFill:true,activePrescription:false,selectedAutomatically:false}};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,alternativeAvailable:!!r.alternative,simulation:true,privateValuesExported:false,activePrescription:false}}
