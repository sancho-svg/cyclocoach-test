// R14D — descriptive longitudinal comparison on a fixed, qualified reference.
// Input adapter is not yet a FIT reader. Synthetic rehearsal only.
import {compareRoutes} from '../banc-r5-parcours/routes.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const DAY=86400000,finite=Number.isFinite,ck=(v,m)=>{if(!v)throw Error(m)};
const range=(v,a,b)=>finite(v)&&v>=a&&v<=b;
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
export const RULES=Object.freeze({recentDays:21,priorDays:42,minDaysPerPeriod:4,minCoverage:.95,heartMargin:3,powerTolerance:.03,speedTolerance:.03,cadenceTolerance:5,temperatureTolerance:3,windTolerance:2,durationTolerance:.03,experimental:true});
const median=a=>{const s=[...a].sort((a,b)=>a-b),i=Math.floor(s.length/2);return s.length?(s.length%2?s[i]:(s[i-1]+s[i])/2):null};
function traceOK(t){return t&&range(t.length,1000,300000)&&Array.isArray(t.samples)&&t.samples.length===201&&t.samples.every(p=>p===null||p&&range(p.lat,-75,75)&&range(p.lon,-180,180))&&Math.abs(t.coverage-t.samples.filter(Boolean).length/201)<1e-9}
function refOK(r){return r&&id(r.protocol)&&id(r.setup)&&['indoor-power','road-speed'].includes(r.kind)&&range(r.durationS,1200,7200)&&range(r.cadence,30,150)&&range(r.temperature,-10,45)&&(r.kind==='indoor-power'?range(r.workload,40,1000)&&id(r.powerDevice):range(r.workload,5,45)&&traceOK(r.trace)&&range(r.headwind,-20,20)&&range(r.crosswind,0,20)&&r.surface==='dry')}
function comparePeriod(a,b){
 if(a.length<RULES.minDaysPerPeriod||b.length<RULES.minDaysPerPeriod)return {direction:'insufficient',delta:null,sensitivity:null};
 const delta=median(a)-median(b),v=[delta];
 // Perturb one independent day in either period, not individual samples.
 for(let i=0;i<a.length;i++)v.push(median(a.filter((_,j)=>i!==j))-median(b));
 for(let i=0;i<b.length;i++)v.push(median(a)-median(b.filter((_,j)=>i!==j)));
 const lo=Math.min(...v),hi=Math.max(...v),m=RULES.heartMargin;
 return {direction:hi< -m?'lower-heart-rate':lo>m?'higher-heart-rate':lo>=-m&&hi<=m?'within-pilot-margin':'unstable',delta,sensitivity:{lower:lo,upper:hi,method:'leave-one-day-out-not-confidence-interval'}};
}
export function reviewPerformance({mode,reference,records,now}={}){
 ck(mode==='simulation'&&refOK(reference)&&Array.isArray(records)&&records.length<=10000,'invalid-input');
 const end=Date.parse(localDay(now)+'T00:00:00Z'),Q=RULES,seen=new Set(),days={recent:new Map(),prior:new Map()},rejected={outside:0,quality:0,protocol:0,conditions:0,workload:0,route:0};
 for(const r of records){
  ck(id(r?.activityId)&&!seen.has(r.activityId)&&Number.isSafeInteger(r.at)&&r.at>=0&&r.at<=now,'invalid-activity');seen.add(r.activityId);
  const day=localDay(r.at),age=(end-Date.parse(day+'T00:00:00Z'))/DAY;
  if(age<1||age>Q.priorDays+Q.recentDays){rejected.outside++;continue}
  if(r.quality!=='strict'||r.primary!==true||r.continuous!==true||r.steady!==true||!range(r.coverage,Q.minCoverage,1)||!range(r.heart,35,220)||r.heartSensorVerified!==true){rejected.quality++;continue}
  if(r.kind!==reference.kind||r.protocol!==reference.protocol||r.setup!==reference.setup||!range(r.durationS,1200,7200)||Math.abs(r.durationS/reference.durationS-1)>Q.durationTolerance||!range(r.cadence,30,150)||Math.abs(r.cadence-reference.cadence)>Q.cadenceTolerance){rejected.protocol++;continue}
  if(!range(r.temperature,-10,45)||Math.abs(r.temperature-reference.temperature)>Q.temperatureTolerance||r.conditionsVerified!==true){rejected.conditions++;continue}
  if(!finite(r.workload)||Math.abs(r.workload/reference.workload-1)>(r.kind==='indoor-power'?Q.powerTolerance:Q.speedTolerance)){rejected.workload++;continue}
  if(r.kind==='indoor-power'){
   if(r.powerDevice!==reference.powerDevice||r.powerMeasured!==true||r.calibrationVerified!==true){rejected.quality++;continue}
  }else{
   if(!range(r.headwind,-20,20)||!range(r.crosswind,0,20)||Math.abs(r.headwind-reference.headwind)>Q.windTolerance||Math.abs(r.crosswind-reference.crosswind)>Q.windTolerance||r.surface!==reference.surface||r.noDraftingConfirmed!==true){rejected.conditions++;continue}
   if(!traceOK(r.trace)||!compareRoutes(reference.trace,r.trace).sameDirectionCandidate){rejected.route++;continue}
  }
  const bucket=days[age<=Q.recentDays?'recent':'prior'],a=bucket.get(day)??[];a.push(r.heart);bucket.set(day,a);
 }
 const values=k=>[...days[k].values()].map(median),a=values('recent'),b=values('prior'),comparison=comparePeriod(a,b);
 return {schema:'R14D-performance-evidence-v1',kind:reference.kind,coverage:{recentDays:a.length,priorDays:b.length,acceptedRecords:records.length-Object.values(rejected).reduce((a,b)=>a+b,0),rejected},comparison,experimental:true,simulation:true,physiologicalImprovementProven:false,fitnessEstimated:false,automaticGridChange:false,activePrescription:false,coordinatesExported:false,datesExported:false};
}
