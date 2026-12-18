import {readFIT} from '../../fit.mjs';
import {inspectFit} from '../../banc-r21a-bilan-coros/fit-energy.mjs';
import {energy} from '../../banc-r21a-bilan-coros/bilan.mjs';
const check=(x,code)=>{if(!x)throw Error(code)};
const measure=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max?n:null;
export function metrics(fit,session){
 const e=energy(fit);
 return {start:fit.start,kind:fit.kind,elapsed:fit.elapsed,timer:fit.timer,
  distance:fit.distanceCm===null?null:fit.distanceCm/1e5,
  heart:measure(session[16],25,250),cadence:measure(session[18],0,220),
  kcal:e.kcal,rate:e.perHour};
}
// Consecutive elapsed-time bins. Keep gaps and do not infer missing sensor readings.
export function series(rows,start,elapsed,size=72){
 const bins=Array.from({length:size},()=>[0,0,0,0]);
 let previous=-Infinity;
 for(const {fields:f} of rows){
  const t=(f[253]+631065600)*1000-start;
  if(!Number.isFinite(t)||f[253]==null||t<0||t>elapsed)continue;
  if(t<=previous)return [];
  previous=t;
  const b=bins[Math.min(size-1,Math.floor(t*size/elapsed))];
  const hr=measure(f[3],25,250),rpm=measure(f[4],0,220);
  if(hr!==null){b[0]+=hr;b[1]++}
  if(rpm!==null){b[2]+=rpm;b[3]++}
 }
 return bins.map(([h,n,c,m])=>[n?h/n:null,m?c/m:null]);
}
export async function compareCopies(live,backup,expected){
 const a=await inspectFit(live);
 check(a.raw===expected,'HISTORIQUE');
 const b=await inspectFit(backup);
 check(a.raw===b.raw&&a.signature===b.signature&&a.count===b.count,'COPIE');
 const records=readFIT(live);
 const session=records.find(m=>m.global===18).fields;
 return {...metrics(a,session),series:series(records.filter(m=>m.global===20),a.start,a.elapsed)};
}
