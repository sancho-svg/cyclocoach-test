// R8H: aggregate observed one-second intervals; modes never pooled.
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
import {reviewTimer,quantizationEnvelope} from '../banc-r7g-chrono/quantization.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const valid=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const int=(x,a,b)=>Number.isInteger(x)&&valid(x,a,b);
const modes=['strict','provisional-interior','conditional-candidate','declared-only'];
const metrics=['observed','heart','cadence','positiveCadence','speed','movingSpeed','power','positivePower','roadGeometry','roadCadenceHeartGeometry'];
export const blank=()=>({files:0,declaredTimerMs:0,windowSeconds:0,filesWithObserved:0,seconds:Object.fromEntries(metrics.map(k=>[k,0]))});
export const empty=()=>Object.fromEntries(['road','indoor','virtual'].map(k=>[k,Object.fromEntries(modes.map(m=>[m,blank()]))]));
export function selectGate(messages){
 const original=chooseWindows(messages);
 if(original.mode!=='declared-only')return original;
 const review=reviewTimer(messages);
 if(review.status!=='conditional-candidate')return original;
 const q=quantizationEnvelope(messages);
 return q.compatible?{mode:'conditional-candidate',windows:q.windows,strict:false,reason:q.reason}:original;
}
export function qualify(messages,kind,{active=()=>true,gate=selectGate(messages)}={}){
 const sessions=messages.filter(m=>m.global===18);check(sessions.length===1,'Session unique requise');
 const s=sessions[0].fields, start=s[2],elapsed=s[7],timer=s[8];
 check(int(start,0,0x7fffffff)&&int(elapsed,1000,86400000)&&int(timer,1,elapsed),'Durées déclarées incompatibles');
 check(modes.includes(gate.mode)&&Array.isArray(gate.windows),'Mode inconnu');
 let previousEnd=start,windowSeconds=0;
 for(const w of gate.windows){check(w.length===2&&int(w[0],start,start+elapsed/1000)&&int(w[1],w[0]+1,start+elapsed/1000)&&w[0]>=previousEnd,'Fenêtre incohérente');previousEnd=w[1];windowSeconds+=w[1]-w[0];}
 check(windowSeconds*1000<=timer&&(gate.mode!=='declared-only'||windowSeconds===0),'Fenêtres hors durée');
 const rows=messages.filter(m=>m.global===20).map(m=>m.fields),counts=new Map();
 for(const r of rows)if(int(r[253],start,start+Math.ceil(elapsed/1000)))counts.set(r[253],(counts.get(r[253])??0)+1);
 const result=blank();result.files=1;result.declaredTimerMs=timer;result.windowSeconds=windowSeconds;
 const c=result.seconds;let wi=0;
 for(let i=0;i<rows.length-1;i++){
  if(i%4096===0)check(active(),'Interruption');
  const a=rows[i],b=rows[i+1],t=a[253],u=b[253];
  if(counts.get(t)!==1||counts.get(u)!==1||u-t!==1)continue;
  // A non-monotone record sequence is rejected as a whole below.
  while(wi<gate.windows.length&&gate.windows[wi][1]<=t)wi++;
  const w=gate.windows[wi];if(!w||t<w[0]||u>w[1])continue;
  const hr=[a[3],b[3]].every(x=>int(x,35,220)),cad=[a[4],b[4]].every(x=>int(x,0,200));
  const speed=[a[73]??a[6],b[73]??b[6]].every(x=>int(x,0,30000));
  const moving=speed&&[a[73]??a[6],b[73]??b[6]].every(x=>x>=1500);
  const power=[a[7],b[7]].every(x=>int(x,0,65534));
  const d=(b[5]-a[5])/100,altA=(a[78]??a[2]),altB=(b[78]??b[2]),rise=(altB-altA)/5;
  const geometry=kind==='road'&&[a[5],b[5]].every(x=>int(x,0,0xfffffffe))&&[altA,altB].every(x=>int(x,0,47500))&&valid(d,.01,30)&&valid(rise,-5,5);
  c.observed++;if(hr)c.heart++;if(cad)c.cadence++;if(cad&&a[4]>0&&b[4]>0)c.positiveCadence++;
  if(speed)c.speed++;if(moving)c.movingSpeed++;
  if(power)c.power++;if(power&&a[7]>0&&b[7]>0)c.positivePower++;
  if(geometry)c.roadGeometry++;if(geometry&&hr&&cad&&a[4]>0&&b[4]>0)c.roadCadenceHeartGeometry++;
 }
 let last=-Infinity,ordered=true;for(const r of rows){const t=r[253];if(!Number.isInteger(t))continue;if(t<last)ordered=false;last=t;}
 if(!ordered){for(const k of metrics)c[k]=0;}
 check(c.observed<=windowSeconds&&metrics.every(k=>c[k]<=c.observed),'Durées observées incohérentes');
 result.filesWithObserved=c.observed>0?1:0;check(active(),'Interruption');
 return {mode:gate.mode,ordered,result};
}
export function aggregate(target,q){const t=target[q.mode],r=q.result;for(const k of ['files','declaredTimerMs','windowSeconds','filesWithObserved'])t[k]+=r[k];for(const k of metrics)t.seconds[k]+=r.seconds[k];}
