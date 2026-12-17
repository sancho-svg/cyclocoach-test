import {predict} from './evaluate.mjs';
import {synthetic} from './scenarios.mjs';
export function latency(from,to,speed=5,duration=300){
 const inputs=synthetic(from,to,speed,duration),rows=predict(inputs).map((r,i)=>({...r,x:inputs[i].x})).filter(p=>p.x>=0&&p.x<=duration);
 const first=fn=>{const r=rows.find(fn);return r?{metres:r.x,seconds:r.x/speed}:null;};
 const stat=key=>({
  halfway:first(p=>Number.isFinite(p[key])&&(p[key]-from)/(to-from)>=.5),
  settled:first((p,i)=>rows.slice(i,i+3).length===3&&rows.slice(i,i+3).every(q=>Number.isFinite(q[key])&&Math.abs(q[key]-to)<=.5)),
  peakFraction:Math.max(0,...rows.filter(p=>Number.isFinite(p[key])).map(p=>(p[key]-from)/(to-from)))
 });
 return {from,to,speed,duration,signal:first(p=>p.change),old:stat('old'),fresh:stat('fresh')};
}
export function scenarios(){
 return [3,5,8,10].flatMap(speed=>[[0,5],[5,0],[5,-4],[0,-4],[0,2],[0,5,40],[0,5,80]].map(([a,b,d])=>latency(a,b,speed,d)));
}
