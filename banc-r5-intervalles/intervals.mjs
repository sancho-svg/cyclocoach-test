// R5: provisional descriptive observations, never a qualified clock or official score.
import {describeGlobal} from '../banc-r5-bilan/global.mjs';
import {diagnoseTimer} from '../banc-r5-chrono/timer.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const valid=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const round=x=>Math.round(x*100)/100;
export function chooseWindows(messages){
 const d=diagnoseTimer(messages),s=messages.find(x=>x.global===18).fields;
 const refuse=reason=>({mode:'declared-only',reason,windows:[],marginSeconds:0,strict:false});
 if(!d.strictTimerVerified&&!(d.reason==='duration-mismatch'&&d.timerHasFraction))return refuse(d.reason);
 const pairs=[];let start=null;
 for(const {fields:f} of messages.filter(m=>m.global===21&&m.fields[0]===0)){
  if(f[1]===0)start=f[253];else{pairs.push([start,f[253]]);start=null;}
 }
 const delta=Math.abs(pairs.reduce((n,[a,b])=>n+(b-a)*1000,0)-s[8]);
 if(d.strictTimerVerified)return {mode:'strict',reason:'exact',windows:pairs,marginSeconds:0,strict:true};
 // Pilot policy: conditional compatibility, not proof of quantization. Maximum 1 s per pair, capped at 5 s.
 if(delta>Math.min(5000,1000*pairs.length))return refuse('outside-pilot-bound');
 const windows=pairs.map(([a,b])=>[a+2,b-2]).filter(([a,b])=>b>a);
 if(!windows.length)return refuse('no-interior-window');
 return {mode:'provisional-interior',reason:'compatible-with-quantization-model',windows,marginSeconds:2,strict:false};
}
const metric=()=>({sum:0,seconds:0,max:null});
function add(m,a,b){m.sum+=(a+b)/2;m.seconds++;m.max=Math.max(m.max??0,a,b);}
function view(m,t){return {mean:m.seconds?round(m.sum/m.seconds):null,max:m.max,seconds:m.seconds,coveragePercent:round(m.seconds/t*100)}}
export async function inspectIntervals(bytes,{active=()=>true}={}){
 const guard=()=>check(active(),'Lecture interrompue');guard();const raw=bytes.slice();
 const global=await describeGlobal(raw,{active}),messages=readFIT(raw.buffer),gate=chooseWindows(messages),rows=records(messages);
 const counts=new Map();for(const r of rows)if(r.time!==null)counts.set(r.time,(counts.get(r.time)||0)+1);
 const unique=r=>r.time!==null&&counts.get(r.time)===1;
 const hr=metric(),cad=metric(),positive=metric(),speed=metric();let seconds=0,wi=0;
 for(let i=0;i<rows.length-1;i++){
  if(i%4096===0)guard();const a=rows[i],b=rows[i+1];
  if(!unique(a)||!unique(b)||b.time-a.time!==1)continue;
  while(wi<gate.windows.length&&gate.windows[wi][1]<=a.time)wi++;
  const w=gate.windows[wi];if(!w||a.time<w[0]||b.time>w[1])continue;
  seconds++;if(valid(a.hr,35,220)&&valid(b.hr,35,220))add(hr,a.hr,b.hr);
  if(valid(a.cadence,0,200)&&valid(b.cadence,0,200)){add(cad,a.cadence,b.cadence);if(a.cadence>0&&b.cadence>0)add(positive,a.cadence,b.cadence);}
  if(valid(a.speed,0,108)&&valid(b.speed,0,108))add(speed,a.speed,b.speed);
 }
 const t=global.preview.timerSeconds;guard();return {schema:'R5-intervalles-v1',crcVerified:global.preview.crcVerified,declared:global.declared,mode:gate.mode,reason:gate.reason,strictTimerVerified:gate.strict,marginSeconds:gate.marginSeconds,observed:{seconds,coveragePercent:round(seconds/t*100),heart:view(hr,t),cadence:view(cad,t),positiveCadence:view(positive,t),speed:view(speed,t)},associationAuthorized:false,phaseAttributionAuthorized:false,officialScore:null,learningEligible:false,persisted:false};
}
export function diagnostic(v){return {ok:true,crcVerified:v.crcVerified,mode:v.mode,reason:v.reason,strictTimerVerified:v.strictTimerVerified,marginSeconds:v.marginSeconds,observationsAvailable:v.observed.seconds>0,persisted:v.persisted,associationAuthorized:v.associationAuthorized,phaseAttributionAuthorized:v.phaseAttributionAuthorized,learningEligible:v.learningEligible};}
