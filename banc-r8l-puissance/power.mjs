// R8L — descriptive indoor power only. Exact consecutive one-second intervals.
// Each interval uses the mean of its two recorded endpoints, including valid zeroes.
const modes=['strict','provisional-interior','conditional-candidate','declared-only'];
export const durations=Object.freeze([60,300,600,1200,1800,3600]);
const check=(x,m)=>{if(!x)throw Error(m)};
const int=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
const validPower=x=>int(x,0,2000);
const blank=()=>({files:0,filesWithPower:0,seconds:0,positiveSeconds:0,aboveLimitIntervals:0,longestRun:0,byDuration:Object.fromEntries(durations.map(d=>[d,{files:0,best:null}]))});
export const createPower=()=>({seen:new Set(),modes:Object.fromEntries(modes.map(m=>[m,blank()]))});
export function analyzePower(messages,gate,ordered,{active=()=>true}={}){
 check(modes.includes(gate.mode)&&Array.isArray(gate.windows),'Mode inconnu');
 let previous=-Infinity;for(const w of gate.windows){check(w.length===2&&Number.isSafeInteger(w[0])&&Number.isSafeInteger(w[1])&&w[1]>w[0]&&w[0]>=previous,'Fenêtres invalides');previous=w[1];}
 check(gate.mode!=='declared-only'||gate.windows.length===0,'Fenêtre déclarée interdite');
 const out={seconds:0,positiveSeconds:0,aboveLimitIntervals:0,longestRun:0,best:Object.fromEntries(durations.map(d=>[d,null]))};
 if(!ordered||!gate.windows.length)return out;
 const rows=messages.filter(x=>x.global===20).map(x=>x.fields),counts=new Map();
 let last=-Infinity;for(const r of rows){const t=r[253];if(!Number.isSafeInteger(t))continue;if(t<last)return out;last=t;counts.set(t,(counts.get(t)??0)+1);}
 let prefix=[0],wi=0,prevEnd=null,prevWindow=-1;
 const reset=()=>{prefix=[0];prevEnd=null;prevWindow=-1;};
 for(let i=0;i<rows.length-1;i++){
  if(i%2048===0)check(active(),'Interruption');
  const a=rows[i],b=rows[i+1],t=a[253],u=b[253];
  if(!Number.isSafeInteger(t)||u-t!==1||counts.get(t)!==1||counts.get(u)!==1){reset();continue;}
  while(wi<gate.windows.length&&gate.windows[wi][1]<=t)wi++;
  const w=gate.windows[wi];if(!w||t<w[0]||u>w[1]){reset();continue;}
  if([a[7],b[7]].some(x=>int(x,2001,65534)))out.aboveLimitIntervals++;
  if(!validPower(a[7])||!validPower(b[7])){reset();continue;}
  if(prevEnd!==t||prevWindow!==wi)reset();
  const sum=a[7]+b[7];prefix.push(prefix[prefix.length-1]+sum);prevEnd=u;prevWindow=wi;
  out.seconds++;if(a[7]>0&&b[7]>0)out.positiveSeconds++;
  const len=prefix.length-1;out.longestRun=Math.max(out.longestRun,len);
  for(const d of durations){if(len<d)continue;const mean=(prefix[len]-prefix[len-d])/(2*d);if(out.best[d]===null||mean>out.best[d])out.best[d]=mean;}
 }
 check(active(),'Interruption');check(out.seconds<=gate.windows.reduce((s,w)=>s+w[1]-w[0],0),'Durée incohérente');return out;
}
export function observePower(h,m,kind,id,gate,ordered,active=()=>true){
 if(kind!=='indoor')return;
 check(!h.seen.has(id),'Séance déjà comptée');h.seen.add(id);
 const r=analyzePower(m,gate,ordered,{active}),t=h.modes[gate.mode];t.files++;if(r.seconds>0)t.filesWithPower++;
 for(const k of ['seconds','positiveSeconds','aboveLimitIntervals'])t[k]+=r[k];t.longestRun=Math.max(t.longestRun,r.longestRun);
 for(const d of durations){if(r.best[d]===null)continue;const p=t.byDuration[d];p.files++;p.best=p.best===null?r.best[d]:Math.max(p.best,r.best[d]);}
}
export function finishPower(h,timing){
 const summary={},sport={};
 for(const mode of modes){const t=h.modes[mode],q=timing[mode];check(t.files===q.files&&t.seconds<=q.seconds.power&&t.positiveSeconds<=q.seconds.positivePower,'Divergence avec qualification temporelle');
  summary[mode]={files:t.files,filesWithPower:t.filesWithPower,seconds:t.seconds,positiveSeconds:t.positiveSeconds,aboveLimitIntervals:t.aboveLimitIntervals,longestRun:t.longestRun,byDuration:Object.fromEntries(durations.map(d=>[d,t.byDuration[d].files]))};
  sport[mode]=Object.fromEntries(durations.map(d=>[d,t.byDuration[d].best===null?null:Math.round(t.byDuration[d].best*10)/10]));
 }
 return {summary:{schema:'R8L-indoor-power-v1',modes:summary,durations:[...durations],maxAcceptedWatts:2000,method:'mean-of-two-recorded-endpoints-per-second',zeroIncluded:true,ftpEstimated:false,roadPowerEstimated:false,deviceCalibrationVerified:false,learningEligible:false},sport};
}
export function publicReport(r){const {sports,pairSports,powerSport,...safe}=r;return safe;}
export function lines(r){const out=['Puissance enregistrée en intérieur uniquement. Moyennes descriptives des deux relevés bordant chaque seconde. Zéros conservés. Limite de contrôle 2 000 W ; aucune FTP déduite. Étalonnage du capteur non vérifié.'];for(const m of modes){out.push('',m);for(const d of durations){const v=r.powerSport[m][d];out.push((d/60)+' min : '+(v===null?'durée continue indisponible':v+' W')+' | '+r.powerHistory.modes[m].byDuration[d]+' séances admissibles');}}return out.join('\n')+'\n\n'+JSON.stringify(publicReport(r),null,2);}
