// R13V — movement evidence independent of route match, simulated only here.
import {displacement} from '../gps-velo-v1/gpsvelo-v1-motion.mjs';
const finite=Number.isFinite;
export function createRollingEvidence(){
 let history=[],seen=-1;const counts={moving:0,still:0,unknown:0};
 function emit(t,kind){counts[kind]++;return {timeMs:t,kind}}
 function gap(){history=[]}
 function update(f,now){
  if(!Number.isSafeInteger(now)||now<0)throw Error('clock-invalid');
  if(!Number.isSafeInteger(f?.t)||f.t<=seen||now<f.t||now-f.t>=4000||!finite(f.lat)||Math.abs(f.lat)>75||!finite(f.lon)||Math.abs(f.lon)>180||!finite(f.accuracy)||f.accuracy<=0||f.accuracy>15){gap();return emit(now,'unknown')}
  seen=f.t;
  if(f.speed!==null&&f.speed!==undefined&&(!finite(f.speed)||f.speed<0||f.speed>25)){gap();return emit(f.t,'unknown')}
  if(finite(f.speed)&&f.speed<1.5){gap();return emit(f.t,'still')}
  const p={latitude:f.lat,longitude:f.lon,accuracy:f.accuracy,timestamp:f.t},last=history.at(-1);
  if(last){const dt=f.t-last.timestamp;if(dt>=4000){gap()}else if(displacement(last,p).metres>last.accuracy+p.accuracy+25*dt/1000){gap();return emit(f.t,'unknown')}}
  history.push(p);history=history.filter(x=>f.t-x.timestamp<=10000).slice(-32);
  // Two consecutive, independently resolved displacements; no bearing
  // agreement needed for hydration (turns are still movement).
  function qualified(a,b){const dt=(b.timestamp-a.timestamp)/1000;if(dt<2.5||dt>5)return false;const d=displacement(a,b).metres;return d>Math.max(8,1.5*(a.accuracy+b.accuracy))&&d/dt>=1.5&&d/dt<=25}
  for(let j=history.length-2;j>=1;j--){const b=history[j];if(!qualified(b,p))continue;for(let i=j-1;i>=0;i--)if(qualified(history[i],b))return emit(f.t,'moving')}
  return emit(f.t,'unknown');
 }
 return {update,gap,summary:()=>({...counts,coordinatesExported:false})};
}
