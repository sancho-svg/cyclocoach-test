// R14T — post-session evaluation, not an exercise prescription.
// All provenance attestations in this prototype are synthetic.
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
import {extractRoadReference} from '../banc-r14g-reference-route/extract.mjs';
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b,token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
export function evaluateAssessment({mode,messages,plan,meta,outcome}={}){
 if(mode!=='simulation'||!Array.isArray(messages)||messages.length>200000||!['power-20','road-reference'].includes(plan?.method)||!token(plan.id)||!token(plan.activityId)||!int(plan.startOffsetS,600,86400)||plan.durationS!==1200)throw Error('invalid-assessment-input');
 const base={schema:'R14T-assessment-v1',method:plan.method,planId:plan.id,simulation:true,activePrescription:false,thresholdChangeAuthorized:false,learningEligible:false,ftpWatts:null,meanPowerWatts:null,reference:null,ledgerResult:null};
 const refuse=reason=>({...base,status:'non-evaluable',reason});
 if(outcome?.planId!==plan.id||outcome.activityId!==plan.activityId||outcome.completed!==true||outcome.interrupted!==false||outcome.safetyEvent!==false||outcome.phaseHistoryVerified!==true)return refuse('outcome-unqualified');
 if(meta?.source!=='simulation-fixture'||meta.activityId!==plan.activityId||!['primary','archiveIntegrityVerified','protocolAssociationVerified','heartSensorVerified'].every(k=>meta[k]===true))return refuse('provenance-unqualified');
 if(plan.method==='road-reference'){
  const r=extractRoadReference({mode,messages,meta,startOffsetS:plan.startOffsetS,durationS:plan.durationS});
  if(!r.record)return refuse(r.reason);
  return {...base,status:'evaluated',reason:'reference-only',ledgerResult:'reference-no-power',reference:{speedKmh:r.record.workload,heartMean:r.record.heart,cadenceMean:r.record.cadence,distanceM:r.record.trace.length},ftpEstimated:false};
 }
 // Fixed 20-minute test, not the best 20 minutes retrospectively.
 if(plan.protocol!=='ftp20-standardized-v1'||plan.startOffsetS<2700||meta.warmupProtocolVerified!==true||meta.powerMeasured!==true||meta.calibrationVerified!==true||!token(meta.powerDevice)||meta.conditionsVerified!==true)return refuse('power-protocol-unqualified');
 if(classifyActivity(messages).type!=='indoor')return refuse('not-indoor');
 const gate=chooseWindows(messages),s=messages.find(x=>x.global===18).fields,begin=s[2]+plan.startOffsetS,end=begin+1200;
 if(!gate.strict||!gate.windows.some(([a,b])=>begin-2700>=a&&end<=b))return refuse('clock-unqualified');
 const rows=new Map();let last=-Infinity;
 for(const {fields:f} of messages.filter(x=>x.global===20)){const t=f[253];if(!Number.isSafeInteger(t)||t<=last)return refuse('time-ambiguous');last=t;if(t>=begin&&t<=end)rows.set(t,f)}
 if(rows.size!==1201)return refuse('samples-incomplete');
 let power=0,heart=0;
 for(let t=begin;t<end;t++){
  const a=rows.get(t),b=rows.get(t+1);
  // A measured zero is legitimate; missing values are never interpreted as zero.
  if(![a,b].every(f=>f&&int(f[7],0,2000)&&int(f[3],35,220)))return refuse('measure-unqualified');
  power+=(a[7]+b[7])/2;heart+=(a[3]+b[3])/2;
 }
 const mean=power/1200;
 if(mean<=0)return refuse('no-positive-power');
 return {...base,status:'evaluated',reason:'protocol-derived-estimate',meanPowerWatts:mean,ftpWatts:mean*.95,ftpEstimated:true,ftpMethod:'0.95-times-20min-measured-mean',heartMean:heart/1200,ledgerResult:'power-derived',physiologicalThresholdProven:false};
}
export function publicSummary(x){return {schema:x.schema,status:x.status,reason:x.reason,method:x.method,simulation:true,personalValuesExported:false,activePrescription:false}}
