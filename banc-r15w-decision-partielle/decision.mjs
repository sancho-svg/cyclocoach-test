// R15W — partial-history evidence gate. Never turns unobserved cycling into zero.
// Descriptive duration suggestions only; not permission to exercise.
import {assessCoverage} from '../banc-r15v-couverture/coverage.mjs';
import {reviewWellbeing} from '../banc-r14k-recuperation-journal/wellbeing.mjs';
import {availabilityView} from '../banc-r11n-disponibilites/availability.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},num=x=>Number.isFinite(x)&&x>=0;
export function reviewPartialHistory({mode,calendar,journal,availability,now,environment,conditions}={}){
 ck(mode==='simulation'&&['road','indoor'].includes(environment),'simulation-required');
 const c=assessCoverage({calendar,now}),w=reviewWellbeing({mode,journal,now}),today=localDay(now),a=availabilityView(availability,now).days.find(r=>r.today);
 const base={schema:'R15W-partial-context-v1',status:'review-required',reason:null,coverage:c.windows,confirmationPriority:c.confirmationQueue.filter(r=>r.priority!=='background').map(r=>r.date),scenario:null,simulation:true,activePrescription:false,exerciseClearance:false,recoveryEstimated:false,fitnessEstimated:false,restInferred:false,missingDaysImputed:false,persisted:false};
 const block=reason=>({...base,reason});
 if(w.caution==='stop-and-seek-medical-help')return {...block('health-warning'),status:'stop'};
 if(['defer-intensity-review','review-before-intensity'].includes(w.caution))return block('wellbeing-caution');
 if(calendar.c.rows[42].recordedSessions>0)return block('already-recorded');
 if(a?.status!=='available')return block('availability-unconfirmed');
 if(w.currentObservation!=='recent-today'||w.caution!=='no-reported-alert')return block('current-wellbeing-missing');
 // High recorded minimum is an adverse observation even if that date is unconfirmed.
 // Earlier recorded-day upper bounds describe the available sample only.
 const background=calendar.c.rows.slice(0,39).filter(r=>r.recordedSessions>0);
 const bounded=background.length>=4&&background.every(r=>num(r.strictUpper));
 const ref=bounded?background.reduce((s,r)=>s+r.strictUpper,0)/background.length:null;
 const last=calendar.c.rows.slice(39,42).filter(r=>r.recordedSessions>0);
 if(ref!==null&&ref>0&&(last.some(r=>r.strictLower>=2*ref)||last.length>=2&&last.reduce((s,r)=>s+r.strictLower,0)>=3*ref))return block('high-recorded-load-review');
 if(c.completeDailyTrendAvailable)return {...base,status:'full-calendar-review',reason:'complete-history-use-established-planner'};
 if(c.needsRecentReview)return block('recent-history-needs-confirmation');
 if(conditions?.source!=='simulation-fixture'||conditions.date!==today||conditions.environment!==environment||conditions.environmentQualified!==true||environment==='road'&&(conditions.weather!=='safe'||conditions.routeQualified!==true))return block('conditions-unqualified');
 if(!bounded||!(ref>0))return block('recorded-load-reference-insufficient');
 // If the recent confirmed load is not demonstrably small relative to this
 // descriptive comparator, do not offer even a short hypothetical scenario.
 const recent=calendar.c.rows.slice(39,42);
 const sum=recent.reduce((s,r)=>s+(r.recordedSessions?r.strictUpper:0),0);
 if(!Number.isFinite(sum)||sum>=2*ref)return block('recent-load-review');
 const m=c.duration.windows[1].byKind[environment].medianDeclaredMinutes,short=c.duration.windows[0].byKind[environment].medianDeclaredMinutes;
 if(!num(m)||m<=0)return block('duration-reference-insufficient');
 const minutes=5*Math.floor(Math.min(30,m,short??m)/5);
 if(minutes<15)return block('duration-reference-insufficient');
 return {...base,status:'limited-scenario-only',reason:'recent-confirmed-background-incomplete',scenario:{minutes,kind:'easy-illustrative',phases:[5,minutes-10,5],requiresFullDayReview:true,notAutomaticallySelected:true,referenceIsNotTolerance:true,engineeringCapNotPhysiological:true}};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,reason:r.reason,scenarioAvailable:!!r.scenario,simulation:true,activePrescription:false,privateValuesExported:false}}
