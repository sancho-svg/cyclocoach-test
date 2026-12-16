// R14U — descriptive review of cardiac reference evidence; simulation only.
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const DAY=86400000,ck=(v,m)=>{if(!v)throw Error(m)},int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b,token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const specs={rest:{method:'standardized-waking-rest',min:5,days:21,margin:3,spread:6,range:[30,120]},threshold:{method:'qualified-cycling-threshold-assessment',min:3,days:90,margin:4,spread:5,range:[60,220]},max:{method:'verified-cycling-peak',min:2,days:90,margin:3,spread:5,range:[80,230]}};
const median=a=>{const b=[...a].sort((a,b)=>a-b),i=Math.floor(b.length/2);return b.length%2?b[i]:(b[i-1]+b[i])/2};
export function reviewCardiacReferences({mode,current,observations,now}={}){
 ck(mode==='simulation'&&int(now,0,Number.MAX_SAFE_INTEGER)&&token(current?.revision)&&int(current.rest,30,120)&&int(current.threshold,60,220)&&int(current.max,80,230)&&current.rest<current.threshold&&current.threshold<current.max&&Array.isArray(observations)&&observations.length<=10000,'invalid-input');
 const today=localDay(now),end=Date.parse(today+'T00:00:00Z'),seen=new Set(),groups={rest:new Map(),threshold:new Map(),max:new Map()},rejected={age:0,quality:0,method:0};
 for(const o of observations){
  ck(token(o?.id)&&!seen.has(o.id)&&Object.hasOwn(specs,o.kind)&&int(o.at,0,now),'invalid-observation');seen.add(o.id);
  const s=specs[o.kind],d=localDay(o.at),age=(end-Date.parse(d+'T00:00:00Z'))/DAY;
  if(age<1||age>s.days){rejected.age++;continue}
  if(o.method!==s.method){rejected.method++;continue}
  if(o.source!=='simulation-fixture'||o.provenanceVerified!==true||o.artifactReviewPassed!==true||o.protocolVerified!==true||o.healthConcern!==false||!int(o.value,...s.range)){rejected.quality++;continue}
  if(o.kind!=='rest'&&o.sport!=='cycling'){rejected.quality++;continue}
  if(o.kind==='threshold'&&o.independentAssessmentVerified!==true){rejected.quality++;continue}
  if(o.kind==='max'&&o.peakSustainedVerified!==true){rejected.quality++;continue}
  const bucket=groups[o.kind],a=bucket.get(d)??[];a.push(o.value);bucket.set(d,a);
 }
 const rows={};
 for(const k of Object.keys(specs)){
  const s=specs[k],values=[...groups[k].values()].map(a=>k==='max'?Math.max(...a):median(a)),n=values.length;
  const row={previous:current[k],candidate:null,observedDays:n,status:'insufficient',delta:null,requiresConfirmation:true};
  if(n>=s.min){
   const center=Math.round(median(values)),spread=Math.max(...values)-Math.min(...values);
   if(spread>s.spread)row.status='discordant';
   else if(k==='max'){
    // Repeated peaks only establish that the previously stored maximum may be too low.
    // Lower observed peaks are not evidence of a lower physiological maximum.
    if(Math.min(...values)>=current.max+s.margin){row.candidate=Math.min(...values);row.delta=row.candidate-current.max;row.status='higher-observed-floor-review'}
    else row.status='no-lower-maximum-inferred';
   }else if(Math.abs(center-current[k])>=s.margin&&values.every(v=>center>current[k]?v>current[k]:v<current[k])){
    row.candidate=center;row.delta=center-current[k];row.status='candidate-review';
   }else row.status='no-confirmed-shift';
  }
  rows[k]=row;
 }
 const next={rest:rows.rest.candidate??current.rest,threshold:rows.threshold.candidate??current.threshold,max:rows.max.candidate??current.max};
 const consistent=next.rest<next.threshold&&next.threshold<next.max;
 return {schema:'R14U-cardiac-review-v1',revision:current.revision,rows,rejected,consistent,simulation:true,automaticUpdate:false,clinicalThresholdProven:false,exerciseClearance:false,activePrescription:false,requiresProfessionalReviewForUnexplainedChanges:true};
}
export function publicSummary(r){return {schema:r.schema,simulation:true,reviewedKinds:3,observedDayCounts:Object.fromEntries(Object.entries(r.rows).map(([k,v])=>[k,v.observedDays])),personalValuesExported:false,automaticUpdate:false}}
