// R15I — derive a conditional planned load budget from a structured guided protocol.
// A budget is a scenario under target/ceiling compliance, NOT predicted actual load.
import {buildGuidedProtocol} from '../banc-r14o-protocoles-guides/protocol.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b,token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
export function deriveGuidedForecast({mode,input,cardiac,classification,date,planId}={}){
 ck(mode==='simulation'&&input?.mode==='simulation'&&token(planId)&&typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date,'invalid-context');
 const p=buildGuidedProtocol(input);
 const chosen=input.selection?.preview?.rows?.find(r=>r.appointment?.kind==='guided'&&r.appointment.origin==='coach');
 ck(chosen?.date===date,'appointment-date-divergent');
 ck(cardiac?.source==='simulation-fixture'&&cardiac.profileRevision===p.profileRevision&&int(cardiac.rest,35,120)&&int(cardiac.threshold,60,220)&&int(cardiac.max,80,220)&&cardiac.rest<cardiac.threshold&&cardiac.threshold<cardiac.max,'cardiac-profile-unqualified');
 ck(classification?.source==='simulation-fixture'&&classification.profileRevision===p.profileRevision&&classification.themeId===p.themeId&&classification.sessionId===p.sessionId&&['easy','moderate','demanding'].includes(classification.intensity),'classification-unqualified');
 const fraction=h=>Math.max(0,Math.min(1,(h-cardiac.rest)/(cardiac.max-cardiac.rest)));
 const phases=p.phases.map(q=>{
  ck(q.heartCeiling<=cardiac.max&&q.heartCeiling>cardiac.rest,'ceiling-outside-reference');
  // Cadence alone cannot establish HR. Use only its planned cardiac ceiling.
  const ceiling=q.seconds/60*fraction(q.heartCeiling),target=q.metric==='heart'?q.seconds/60*fraction(q.range[1]):null;
  ck(target===null||target<=ceiling+1e-8,'target-above-ceiling');
  return {role:q.role,seconds:q.seconds,metric:q.metric,ceilingBudget:ceiling,targetBudget:target};
 });
 const ceilingBudget=phases.reduce((s,q)=>s+q.ceilingBudget,0),mixedTargetBudget=phases.reduce((s,q)=>s+(q.targetBudget??q.ceilingBudget),0);
 ck(Number.isFinite(ceilingBudget)&&ceilingBudget>0&&ceilingBudget<=p.totalS/60+1e-8,'budget-invalid');
 return {schema:'R15I-guided-forecast-v1',forecast:{date,planId,source:'simulation-fixture',basis:'heart-reserve-equivalent-minutes-per-day',upper:ceilingBudget,intensity:classification.intensity},phases,ceilingBudget,mixedTargetBudget,scheduledMinutes:p.totalS/60,unallocatedMinutes:(p.budgetS-p.totalS)/60,conditionalOnCompliance:true,actualLoadBoundProven:false,actualLoadEstimated:false,activePrescription:false,exerciseClearance:false,simulation:true,persisted:false};
}
export function publicSummary(x){return {schema:x.schema,phases:x.phases.length,simulation:true,privateValuesExported:false,actualLoadEstimated:false,activePrescription:false}}
