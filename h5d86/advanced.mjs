import {signature} from './route.mjs';
import {readFIT,records} from './fit.mjs';
import {analyze} from './sport.mjs';
export function advanced(buffer,profile={rest:60,max:180,threshold:160},targets=undefined){
 const base=analyze(buffer,targets),r=records(readFIT(buffer));
 const limits=[.6,.7,.8,.9,.95,1].map(x=>Math.round(profile.rest+x*(profile.max-profile.rest)));
 const zones=limits.map((upper,i)=>({upper,lower:i?limits[i-1]+1:0,seconds:0}));let valid=0,effort=0,paired=0,meters=0,hrsum=0;const climbs=[];let c=null;
 function finish(){if(c&&c.gain>=20&&c.distance>=300&&c.seconds>=60){const points=r.filter(p=>p.time>=c.start&&p.time<=c.end&&Number.isFinite(p.lat)&&Number.isFinite(p.lon));const gps=points.length>=10?Array.from({length:11},(_,i)=>{const p=points[Math.round(i*(points.length-1)/10)];return {lat:p.lat,lon:p.lon}}):null;climbs.push({...c,gps,grade:100*c.gain/c.distance,vam:3600*c.gain/c.seconds,hr:c.hrTime?c.hrSum/c.hrTime:null,cadence:c.cadTime>=.8*c.seconds?c.cadSum/c.cadTime:null});}c=null;}
 // Non-overlapping ~100m blocks, climb detection is provisional.
 let start=0;
 for(let i=1;i<r.length;i++){const a=r[i-1],b=r[i],dt=b.time-a.time,dx=b.distance-a.distance;if(a.time!=null&&b.time!=null&&dt>0&&dt<=5&&b.hr>=35&&b.hr<=220){valid+=dt;const z=zones.find(z=>b.hr<=z.upper);if(z)z.seconds+=dt;else effort+=dt;}
 if(a.time==null||b.time==null||a.distance==null||b.distance==null||dt<=0||dt>5||dx<=0||dx/dt>30){finish();start=i;continue;}
 if(b.hr>=35&&b.hr<=220){paired+=dt;meters+=dx;hrsum+=b.hr*dt;}
 const s=r[start];if(s.alt==null||b.alt==null){finish();start=i;continue;}const d=b.distance-s.distance;if(d<100)continue;const gain=b.alt-s.alt,t=b.time-s.time;if(gain/d>=.02&&gain/d<=.25&&t>0&&t<=120){if(!c)c={start:s.time,end:b.time,distance:0,gain:0,seconds:0,hrSum:0,hrTime:0,cadSum:0,cadTime:0};c.end=b.time;c.distance+=d;c.gain+=gain;c.seconds+=t;for(let j=start+1;j<=i;j++){const h=r[j].hr,delta=r[j].time-r[j-1].time;if(h>=35&&h<=220&&delta>0&&delta<=5){c.hrSum+=h*delta;c.hrTime+=delta;}const rpm=r[j].cadence;if(rpm>=20&&rpm<=180&&delta>0&&delta<=5){c.cadSum+=rpm*delta;c.cadTime+=delta;}}}else finish();start=i;
 }finish();
 return {...base,route:base.activity.type==='road'?signature(r):null,cardiac:{method:'Réserve cardiaque, seuils provisoires',zones,aboveMaxSeconds:effort,validSeconds:valid,coverage:valid/base.summary.seconds},efficiency:{speedHr:hrsum?meters*3.6/hrsum:null,definition:'Vitesse moyenne / FC moyenne sur intervalles mobiles appariés; terrain non normalisé',pairedSeconds:paired},climbs:climbs.map(c=>base.activity.type==='road'?c:{...c,gps:null}),score:null,scoreReason:'Notation suspendue: objectifs de séance et barème non validés'};
}
