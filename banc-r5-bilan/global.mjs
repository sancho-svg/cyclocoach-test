// R5 global descriptive report. Reads only, never associates or scores an activity.
import {inspectLocalFit,MAX_BYTES} from '../banc-r5-fit/fit-preview.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const valid=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const integer=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const round=x=>Math.round(x*100)/100;
const check=(x,m)=>{if(!x)throw Error(m)};
function windows(messages,start,end,timer){
 let open=null,last=-1;const result=[];
 for(const {fields:f} of messages.filter(m=>m.global===21&&m.fields[0]===0)){
  const t=f[253];if(!integer(t,start,end)||t<last)return null;last=t;
  if(f[1]===0&&open===null&&(!result.length||t>=result.at(-1)[1]))open=t;
  else if([1,4].includes(f[1])&&open!==null&&t>open){result.push([open,t]);open=null;}
  else return null;
 }
 return open===null&&result.length&&result.reduce((s,[a,b])=>s+b-a,0)===timer?result:null;
}
const metric=()=>({sum:0,seconds:0,max:null});
function add(m,a,b){m.sum+=(a+b)/2;m.seconds++;m.max=Math.max(m.max??0,a,b);}
function view(m,timer){return {mean:m.seconds?round(m.sum/m.seconds):null,max:m.max,seconds:m.seconds,coveragePercent:round(m.seconds/timer*100)}}
export async function describeGlobal(bytes,{active=()=>true}={}){
 check(bytes instanceof Uint8Array&&bytes.length<=MAX_BYTES,'Fichier hors périmètre pilote');
 const guard=()=>check(active(),'Lecture interrompue');guard();const raw=bytes.slice();
 const p=await inspectLocalFit(raw,{active}),messages=readFIT(raw.buffer),rows=records(messages),s=messages.find(x=>x.global===18).fields;
 const start=s[2],timer=p.timerSeconds,tw=windows(messages,start,start+p.elapsedSeconds,timer),counts=new Map();
 for(const r of rows)if(r.time!==null)counts.set(r.time,(counts.get(r.time)||0)+1);
 const unique=r=>r.time!==null&&counts.get(r.time)===1;
 const hr=metric(),cad=metric(),positive=metric(),speed=metric();let observed=0,zeroCadenceSeconds=0,wi=0;
 const quality={missingTime:p.missingTime,duplicates:p.duplicates,excludedTimePairs:0,gapPairs:0,outsideTimerPairs:0};
 for(let i=0;i<rows.length-1;i++){
  if(i%4096===0)guard();const a=rows[i],b=rows[i+1];
  if(!unique(a)||!unique(b)){quality.excludedTimePairs++;continue;}
  if(b.time-a.time!==1){quality.gapPairs++;continue;}
  while(tw&&wi<tw.length&&tw[wi][1]<=a.time)wi++;
  const w=tw?.[wi];if(!w||a.time<w[0]||b.time>w[1]){quality.outsideTimerPairs++;continue;}
  observed++;
  if(valid(a.hr,35,220)&&valid(b.hr,35,220))add(hr,a.hr,b.hr);
  if(valid(a.cadence,0,200)&&valid(b.cadence,0,200)){add(cad,a.cadence,b.cadence);if(a.cadence>0&&b.cadence>0)add(positive,a.cadence,b.cadence);if(a.cadence===0&&b.cadence===0)zeroCadenceSeconds++;}
  if(valid(a.speed,0,108)&&valid(b.speed,0,108))add(speed,a.speed,b.speed);
 }
 const value=(n,a,b)=>valid(n,a,b)?n:null;
 const declared={distanceMeters:p.distanceMeters,ascentMeters:value(s[22],0,30000),descentMeters:value(s[23],0,30000),meanHeart:value(s[16],35,220),maxHeart:value(s[17],35,220),meanCadence:value(s[18],0,200),maxCadence:value(s[19],0,200),meanSpeedKmh:p.distanceMeters===null?null:round(p.distanceMeters/timer*3.6),speedSource:'distance-declared / timer-declared'};
 // Averages are not extrapolated to gaps. A missing timer produces no observed means.
 guard();return {schema:'R5-global-v1',scope:'local-read-only',preview:p,declared,observed:{timerVerified:!!tw,seconds:observed,coveragePercent:round(observed/timer*100),heart:view(hr,timer),cadence:view(cad,timer),positiveCadence:view(positive,timer),zeroCadenceSeconds,speed:view(speed,timer),quality},associationAuthorized:false,phaseAttributionAuthorized:false,officialScore:null,learningEligible:false,persisted:false};
}
