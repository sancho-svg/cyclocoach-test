// Les comparateurs FIT centrés sont construits séparément des estimations.
import {AltitudeTrend} from '../terrain-guide-g9/trend.mjs';
import {bandOf} from '../terrain-guide-g9/range.mjs';
import {referenceWindows} from '../banc-r20g-pente-historique/history.mjs';
import {TransitionMonitor} from './transition.mjs';
const finite=Number.isFinite;
export function fitInputs(rows){
 return rows.map((r,i)=>{
  const p=rows[i-1],delta=p?r.time-p.time:0,dd=p?r.distance-p.distance:0;
  return {t:r.time*1000,d:r.distance,z:r.alt,verticalAccuracy:null,now:r.time*1000,
   eligible:!!p&&[p.lat,p.lon,p.distance,p.time,r.lat,r.lon,r.time,r.distance,r.alt].every(finite)&&delta>0&&delta<=4&&dd>=1.5*delta&&dd<=25*delta};
 });
}
export function phoneInputs(rows){
 return rows.map(r=>({t:finite(r.ageMs)?r.utcMs-r.ageMs:null,now:r.utcMs,d:r.shadow?.qualifiedDistanceM,z:r.altitude,verticalAccuracy:r.altitudeAccuracy,
  eligible:r.classification==='moving'&&finite(r.accuracy)&&r.accuracy>0&&r.accuracy<=15&&finite(r.nativeKmh)&&r.nativeKmh>=5.4&&r.nativeKmh<=90&&finite(r.ageMs)&&r.ageMs>=0&&r.ageMs<=4000&&finite(r.shadow?.qualifiedDistanceM)}));
}
export function predict(inputs){
 const old=new AltitudeTrend(),fresh=new TransitionMonitor();
 return inputs.map(f=>{
  const a=old.observe(f),b=fresh.observe(f,f.now);
  if(b.target!==null||b.qualified||b.voiceAllowed||b.productionApproved||b.navigationAuthorized)throw Error('forbidden');
  return {t:f.t,d:f.d,old:a.value,fresh:b.value,change:b.changing,span:b.spanM,reason:b.reason};
 });
}
function errorStats(pairs){
 const n=pairs.length,errors=pairs.map(([x,y])=>Math.abs(x-y)).sort((a,b)=>a-b);
 return {n,same:pairs.filter(([x,y])=>bandOf(x)===bandOf(y)).length,opposite:pairs.filter(([x,y])=>x*y<0&&Math.min(Math.abs(x),Math.abs(y))>.5).length,
  over2:errors.filter(e=>e>2).length,median:n?(errors[(n-1)>>1]+errors[n>>1])/2:null,p90:n?errors[Math.ceil(n*.9)-1]:null};
}
function continuity(pred,key){
 let last=null,runs=0,samples=0,single=0,steps=0,changes=0,flips=0,before=null;
 for(const p of pred){
  if(!finite(p[key])){if(last&&!before)single++;last=null;before=null;continue;}
  samples++;
  if(!last||p.t<=last.t||p.t-last.t>4000){if(last&&!before)single++;runs++;before=null;}
  else{
   steps++;if(Math.round(p[key]*10)!==Math.round(last[key]*10))changes++;
   if(before&&bandOf(before[key])===bandOf(p[key])&&bandOf(p[key])!==bandOf(last[key]))flips++;
   before=last;
  }
  last=p;
 }
 if(last&&!before)single++;
 return {runs,samples,single,steps,changes,flips};
}
export function joinFit(pred,rows,epoch=0){
 const ref=referenceWindows(rows);let j=-1,previous=null;
 return pred.map(p=>{
  const t=p.t/1000-epoch;if(!finite(p.t)||!finite(t)||previous!==null&&t<=previous)return {...p,ref:null};
  previous=t;
  while(j+1<rows.length&&rows[j+1].time<=t)j++;
  const k=[j,j+1].filter(i=>rows[i]&&Math.abs(rows[i].time-t)<=.75).sort((a,b)=>Math.abs(rows[a].time-t)-Math.abs(rows[b].time-t))[0];
  return {...p,ref:ref[k]??null};
 });
}
export function compare(joined){
 const common=joined.filter(p=>p.ref&&finite(p.old)&&finite(p.fresh)),different=common.filter(p=>bandOf(p.ref.grade40)!==bandOf(p.ref.grade100));
 const compareOne=key=>{
  const pairs=xs=>errorStats(xs.map(p=>[p[key],p.ref.grade40]));
  return {continuity:continuity(joined,key),all:pairs(joined.filter(p=>p.ref&&finite(p[key]))),common:pairs(common),different:pairs(different),newlyAvailable:pairs(joined.filter(p=>p.ref&&finite(p[key])&&!finite(p[key==='old'?'fresh':'old'])))};
 };
 return {rows:joined.length,comparable:joined.filter(p=>p.ref).length,old:compareOne('old'),fresh:compareOne('fresh'),changing:joined.filter(p=>p.change).length,qualified:false,target:null};
}
