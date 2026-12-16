// R15N — simulated chronology of a same-day budget versus independently listed activity intervals.
// Never assert authentic clock provenance; only qualifies internally consistent fixtures.
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)}, instant=x=>Number.isSafeInteger(x)&&x>=0&&x<=8640000000000000;
const token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const finite=x=>Number.isFinite(x)&&x>=0;
export function qualifyTiming({mode,record,evidence,dayRow,now}={}){
 ck(mode==='simulation'&&instant(now)&&record?.source==='simulation-fixture'&&record.basis==='heart-reserve-equivalent-minutes-per-day'&&token(record.planId)&&instant(record.recordedAt)&&record.recordedAt<=now&&finite(record.upper)&&record.upper>0&&record.upper<=1440,'invalid-context');
 ck(record.recordedBeforeDay===false&&record.date===localDay(record.recordedAt)&&record.date<localDay(now)&&dayRow?.date===record.date,'invalid-day');
 const base={schema:'R15N-timing-v1',status:'unqualified',reason:'missing-evidence',fixtureTimingQualified:false,clockProofEstablished:false,activePrescription:false,simulation:true};
 const block=reason=>({...base,reason});
 if(dayRow.closed!==true||!Number.isSafeInteger(dayRow.recordedSessions)||dayRow.recordedSessions<1)return block('day-not-qualified');
 if(!evidence)return base;
 ck(evidence.source==='simulation-fixture'&&evidence.date===record.date&&evidence.planId===record.planId&&evidence.recordedAt===record.recordedAt&&Array.isArray(evidence.intervals)&&evidence.intervals.length<=1000,'evidence-divergent');
 if(evidence.inventoryComplete!==true||evidence.startLogRead!==true)return block('incomplete-evidence');
 ck(instant(evidence.startEventAt)&&evidence.startEventAt<=now&&localDay(evidence.startEventAt)===record.date,'invalid-start-event');
 const ids=new Set();
 for(const x of evidence.intervals){
  ck(token(x.id)&&!ids.has(x.id)&&instant(x.start)&&instant(x.end)&&x.start<x.end&&x.end<=now&&localDay(x.start)<=record.date&&localDay(x.end-1)>=record.date,'invalid-interval');
  ids.add(x.id);
 }
 if(evidence.intervals.length!==dayRow.recordedSessions)return block('inventory-count-mismatch');
 if(!ids.has(evidence.matchedActivityId))return block('start-not-matched');
 const first=Math.min(...evidence.intervals.map(x=>x.start)),match=evidence.intervals.find(x=>x.id===evidence.matchedActivityId);
 if(evidence.startEventAt!==match.start)return block('start-time-divergent');
 if(record.recordedAt>=first||record.recordedAt>=evidence.startEventAt)return block('plan-not-before-all-activity');
 return {...base,status:'fixture-qualified',reason:'before-all-recorded-activity',fixtureTimingQualified:true};
}
export function compareQualifiedDay({mode,record,evidence,dayRow,now}={}){
 const timing=qualifyTiming({mode,record,evidence,dayRow,now});
 let status='unqualified';
 if(timing.fixtureTimingQualified&&finite(dayRow.strictLower)&&finite(dayRow.strictUpper)&&dayRow.strictLower<=dayRow.strictUpper){
 status=dayRow.strictLower>record.upper?'above-budget':dayRow.strictUpper>record.upper?'overlap-budget':dayRow.strictUpper<record.upper?'below-budget':'at-budget';
 }
 return {schema:'R15N-day-comparison-v1',status,timing,dayTotalNotSingleSession:true,catchUpRecommended:false,recoveryEstimated:false,activePrescription:false,simulation:true};
}
export function publicSummary(x){return {schema:x.schema,status:x.status,timingQualifiedInFixture:x.timing.fixtureTimingQualified,clockProofEstablished:false,simulation:true,privateValuesExported:false,activePrescription:false}}
