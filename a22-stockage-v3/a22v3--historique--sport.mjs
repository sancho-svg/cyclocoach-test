import {classifyActivity} from './a22v3--historique--activity.mjs';
import {diagnostics} from './a22v3--historique--diagnostics.mjs';
import {readFIT,records} from './a22v3--historique--fit.mjs';
export const grid=[[91,93,96,102],[91,93,96,100],[90,91,94,98],[87,89,91,96],[86,89,89,93],[82,86,86,90],[80,84,84,87]];
export const labels=['0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +'];
const finite=Number.isFinite;
const div=(a,b)=>b>0?a/b:null;
// Distances FIT in centimetres; zero summary is not proof of zero travel.
export function resolveDistance(s,messages,r){
 const positive=x=>Number.isFinite(x)&&x>0;
 if(positive(s[9]))return {km:s[9]/100000,source:'session'};
 const laps=messages.filter(m=>m.global===19).map(m=>m.fields[9]);
 if(laps.length&&laps.every(x=>Number.isFinite(x)&&x>=0)&&laps.some(positive))return {km:laps.reduce((a,b)=>a+b,0)/100000,source:'laps'};
 const d=r.map(x=>x.distance).filter(x=>Number.isFinite(x)&&x>=0);
 if(d.length>=2&&d.every((x,i)=>!i||x>=d[i-1])&&d.at(-1)>d[0])return {km:(d.at(-1)-d[0])/1000,source:'records'};
 // Estimate only when the speed series covers almost the entire timer duration.
 const seconds=s[8]/1000;
 const validSpeed=v=>Number.isFinite(v)&&v>=0&&v<=108;
 let covered=0,meters=0;
 for(let i=1;i<r.length;i++){
  const a=r[i-1],b=r[i],dt=b.time-a.time;
  if(!finite(a.time)||!finite(b.time)||dt<=0||dt>5||!validSpeed(a.speed)||!validSpeed(b.speed))continue;
  covered+=dt;meters+=(a.speed+b.speed)/7.2*dt;
 }
 if(positive(seconds)&&covered>=seconds*.98&&covered<=seconds*1.02&&meters>0)return {km:meters/1000,source:'speed-integration',estimated:true,coverage:covered/seconds};
 const speed=(s[124]??s[14])*.0036;
 if(positive(seconds)&&positive(speed)&&validSpeed(speed))return {km:speed*seconds/3600,source:'average-speed',estimated:true};
 return {km:null,source:'missing'};
}
export function knownDistance(rows){const v=rows.map(r=>r.summary?.km).filter(x=>Number.isFinite(x)&&x>=0);return {km:v.length?v.reduce((a,b)=>a+b,0):null,missing:rows.length-v.length};}
export function analyze(buffer,targets=grid){
 const messages=readFIT(buffer),r=records(messages),sessions=messages.filter(x=>x.global===18);if(!r.length)throw Error('Aucun relevé sportif');if(sessions.length!==1)throw Error('Une seule session FIT est actuellement prise en charge');
 const s=sessions[0].fields, bins=labels.map((label,i)=>({label,target:targets[i],seconds:0,meters:0,gain:0,hrSum:0,hrTime:0,cadSum:0,cadTime:0,inTarget:0,below:0,above:0,pairedGain:0,pairedTime:0}));
 let excluded=0,downhill=0,accepted=0,previous=-1,invalidHr=0,invalidCad=0;const samples=[];const diagnosticSamples=[];const lab=labels.map(()=>({}));
 for(const x of r){if(!finite(x.distance)||!finite(x.alt)||!finite(x.time)||x.distance<previous)continue;previous=x.distance;samples.push(x);}
 // Centered 50 m distance window; grade is an estimate, not instantaneous sensor grade.
 let lo=0,hi=0;
 for(let i=1;i<samples.length;i++){const a=samples[i-1],b=samples[i],dt=b.time-a.time,dx=b.distance-a.distance;if(dt<=0)continue;if(dt>5||dx<=0||dx/dt>30){excluded+=dt;diagnosticSamples.push({dt,band:-1});continue;}
 const center=(a.distance+b.distance)/2;while(lo+1<i&&samples[lo+1].distance<=center-25)lo++;while(hi<samples.length-1&&samples[hi].distance<center+25)hi++;
 const span=samples[hi].distance-samples[lo].distance;if(span<35||span>100||samples[hi].time-samples[lo].time>120){excluded+=dt;diagnosticSamples.push({dt,band:-1});continue;}
 const grade=100*(samples[hi].alt-samples[lo].alt)/span;if(Math.abs(grade)>35){excluded+=dt;diagnosticSamples.push({dt,band:-1});continue;}if(grade<-.5){diagnosticSamples.push({dt,band:-1});downhill+=dt;continue;}
 const j=grade<.5?0:grade<2.5?1:grade<4.5?2:grade<6.5?3:grade<8.5?4:grade<10.5?5:6;
 if(!finite(b.hr)||b.hr<35||b.hr>220)invalidHr+=dt;if(!finite(b.cadence)||b.cadence<0||b.cadence>200)invalidCad+=dt;
 diagnosticSamples.push({dt,grade,band:j,hr:b.hr,cadence:b.cadence,speed:dx/dt*3.6});
 const z=bins[j],gain=Math.max(0,grade)*dx/100;z.seconds+=dt;z.meters+=dx;z.gain+=gain;accepted+=dt;
 if(finite(b.hr)&&b.hr>=35&&b.hr<=220){z.hrSum+=b.hr*dt;z.hrTime+=dt;z.pairedGain+=gain;z.pairedTime+=dt;}
 if(finite(b.cadence)&&b.cadence>0&&b.cadence<=200){if(finite(b.hr)&&b.hr>=35&&b.hr<=220){const rpm=Math.floor(b.cadence/5)*5,hr=Math.floor(b.hr/5)*5,g=Math.round(grade);const key=[rpm,hr,g].join(':');const q=lab[j][key]??={rpm,hr,grade:g,seconds:0,gain:0,meters:0};q.seconds+=dt;q.gain+=gain;q.meters+=dx;q.hrSum=(q.hrSum??0)+b.hr*dt;const fine=q.fine??={};const f=fine[b.cadence]??={rpm:b.cadence,seconds:0,gain:0,meters:0,hrSum:0};f.seconds+=dt;f.gain+=gain;f.meters+=dx;f.hrSum+=b.hr*dt;}z.cadSum+=b.cadence*dt;z.cadTime+=dt;const [low,min,max,high]=z.target;if(b.cadence>=min&&b.cadence<=max)z.inTarget+=dt;if(b.cadence<low)z.below+=dt;if(b.cadence>high)z.above+=dt;}
 }
 return {activity:classifyActivity(messages),diagnostics:diagnostics(diagnosticSamples,targets),lab:lab.map(x=>Object.values(x)),date:new Date((s[2]+631065600)*1000).toISOString(),summary:{...resolveDistance(s,messages,r),seconds:s[8]/1000,elapsed:s[7]/1000,gain:s[22],speed:s[14]*.0036,hr:s[16],maxHr:s[17],cadence:s[18]},quality:{records:r.length,accepted,excluded,downhill,invalidHr,invalidCad,missingAltitude:r.length-samples.length},bands:bins.map(z=>({label:z.label,target:z.target,seconds:z.seconds,km:z.meters/1000,speed:div(z.meters*3.6,z.seconds),vam:z.label===labels[0]?null:div(z.gain*3600,z.seconds),hr:div(z.hrSum,z.hrTime),hrCoverage:div(z.hrTime*100,z.seconds),cadence:div(z.cadSum,z.cadTime),vamHr:z.label===labels[0]?null:div(z.pairedGain*3600,z.hrSum),adherence:div(z.inTarget*100,z.cadTime),below:div(z.below*100,z.cadTime),above:div(z.above*100,z.cadTime),cadenceCoverage:div(z.cadTime*100,z.seconds),confidence:z.seconds>=120?'indicative':z.seconds>0?'faible':'absente'}))};
}
