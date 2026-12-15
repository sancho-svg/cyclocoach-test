// R8O — descriptive heart/power drift on comparable indoor windows, not a fitness diagnosis.
const modes=['strict','provisional-interior','conditional-candidate','declared-only'];
const check=(x,m)=>{if(!x)throw Error(m)};
const int=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
export const policy=Object.freeze({warmupSeconds:600,halfSeconds:600,minuteSeconds:60,minWatts:40,maxWatts:2000,minCadence:30,maxCadence:150,maxHalfPowerDifferenceFraction:.05,maxMinutePowerDifferenceFraction:.10,maxCadenceDifference:5});
const median=a=>{const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length?(b.length%2?b[i]:(b[i-1]+b[i])/2):null;};
const blank=()=>({files:0,filesWithCandidates:0,filesWithComparable:0,validSeconds:0,candidates:0,powerRejected:0,cadenceRejected:0,comparable:0,rideValues:[]});
export const createDrift=()=>({seen:new Set(),modes:Object.fromEntries(modes.map(m=>[m,blank()]))});
export function analyzeDrift(messages,gate,ordered,{active=()=>true}={}){
 check(modes.includes(gate.mode)&&Array.isArray(gate.windows),'Mode inconnu');
 let end=-Infinity;
 for(const w of gate.windows){check(w.length===2&&Number.isSafeInteger(w[0])&&Number.isSafeInteger(w[1])&&w[1]>w[0]&&w[0]>=end,'Fenêtres invalides');end=w[1];}
 check(gate.mode!=='declared-only'||gate.windows.length===0,'Fenêtre déclarée interdite');
 const out={validSeconds:0,candidates:0,powerRejected:0,cadenceRejected:0,comparable:0,values:[]};
 if(!ordered||!gate.windows.length)return out;
 const rows=messages.filter(x=>x.global===20).map(x=>x.fields),counts=new Map();
 let last=-Infinity;for(const r of rows){const t=r[253];if(!Number.isSafeInteger(t))continue;if(t<last)return out;last=t;counts.set(t,(counts.get(t)??0)+1);}
 const valid=r=>int(r[3],35,220)&&int(r[4],policy.minCadence,policy.maxCadence)&&int(r[7],policy.minWatts,policy.maxWatts);
 let wi=0,prevEnd=null,prevWindow=-1,warm=0,seconds=0,minute=[0,0,0],minutes=[];
 const reset=()=>{prevEnd=null;prevWindow=-1;warm=0;seconds=0;minute=[0,0,0];minutes=[];};
 const mean=(a,j)=>a.reduce((s,x)=>s+x[j],0)/a.length;
 function evaluate(){
  out.candidates++;
  const a=minutes.slice(0,10),b=minutes.slice(10),p1=mean(a,0),p2=mean(b,0),c1=mean(a,1),c2=mean(b,1),h1=mean(a,2),h2=mean(b,2),p=(p1+p2)/2,c=(c1+c2)/2;
  if(Math.abs(p2-p1)>p*policy.maxHalfPowerDifferenceFraction||minutes.some(x=>Math.abs(x[0]-p)>p*policy.maxMinutePowerDifferenceFraction)){out.powerRejected++;return;}
  if(Math.abs(c2-c1)>policy.maxCadenceDifference||minutes.some(x=>Math.abs(x[1]-c)>policy.maxCadenceDifference)){out.cadenceRejected++;return;}
  out.comparable++;out.values.push({hrDelta:h2-h1,driftPercent:100*((h2/p2)/(h1/p1)-1),meanPower:p,meanCadence:c});
 }
 check(active(),'Interruption');
 for(let i=0;i<rows.length-1;i++){
  if(i%4096===0)check(active(),'Interruption');
  const a=rows[i],b=rows[i+1],t=a[253],u=b[253];
  if(!Number.isSafeInteger(t)||u-t!==1||counts.get(t)!==1||counts.get(u)!==1){reset();continue;}
  while(wi<gate.windows.length&&gate.windows[wi][1]<=t)wi++;
  const w=gate.windows[wi];if(!w||t<w[0]||u>w[1]||!valid(a)||!valid(b)){reset();continue;}
  if(prevEnd!==t||prevWindow!==wi)reset();
  prevEnd=u;prevWindow=wi;out.validSeconds++;
  if(warm<policy.warmupSeconds){warm++;continue;}
  minute[0]+=(a[7]+b[7])/2;minute[1]+=(a[4]+b[4])/2;minute[2]+=(a[3]+b[3])/2;seconds++;
  if(seconds===60){minutes.push(minute.map(x=>x/60));seconds=0;minute=[0,0,0];}
  if(minutes.length===20){evaluate();minutes=[];}
 }
 check(active(),'Interruption');
 check(out.candidates===out.powerRejected+out.cadenceRejected+out.comparable&&out.candidates*1200<=out.validSeconds&&out.values.length===out.comparable,'Bilan incohérent');return out;
}
export function observeDrift(h,m,kind,id,gate,ordered,active=()=>true){
 if(kind!=='indoor')return;
 check(!h.seen.has(id),'Séance déjà comptée');h.seen.add(id);
 const r=analyzeDrift(m,gate,ordered,{active}),t=h.modes[gate.mode];t.files++;if(r.candidates)t.filesWithCandidates++;if(r.comparable)t.filesWithComparable++;
 for(const k of ['validSeconds','candidates','powerRejected','cadenceRejected','comparable'])t[k]+=r[k];
 if(r.comparable)t.rideValues.push({driftPercent:median(r.values.map(v=>v.driftPercent)),hrDelta:median(r.values.map(v=>v.hrDelta)),meanPower:median(r.values.map(v=>v.meanPower)),meanCadence:median(r.values.map(v=>v.meanCadence))});
}
export function finishDrift(h,timing){
 const summary={},sport={};
 for(const m of modes){const {rideValues,...a}=h.modes[m],q=timing[m];check(a.files===q.files&&a.validSeconds<=Math.min(q.seconds.heart,q.seconds.positivePower,q.seconds.positiveCadence)&&a.filesWithComparable===rideValues.length,'Divergence avec R8H');summary[m]=a;
  // Three independent rides minimum for a historical median, no pooling modes.
  sport[m]=Object.fromEntries(['driftPercent','hrDelta','meanPower','meanCadence'].map(k=>[k,rideValues.length>=3?Math.round(median(rideValues.map(v=>v[k]))*100)/100:null]));
 }
 return {summary:{schema:'R8O-indoor-drift-v1',policy,modes:summary,minRidesForMedian:3,withinRide:true,nonOverlapping:true,environmentControlled:false,recoveryEstimated:false,fitnessChangeInferred:false,learningEligible:false},sport};
}
export function publicReport(r){const {sports,pairSports,powerSport,loadSport,indexSport,driftSport,...safe}=r;return safe;}
export function lines(r){const out=['Dérive cardiaque descriptive en intérieur : après 10 min continues admissibles, deux périodes consécutives de 10 min, puissances et cadences proches. Les fenêtres ne se chevauchent pas. Écart relatif du ratio FC/puissance : positif si davantage de battements par watt. Température, hydratation et fatigue non contrôlées. Aucune conclusion médicale ni estimation de récupération.'];for(const m of modes){const a=r.driftHistory.modes[m],v=r.driftSport[m];out.push('',m+' : '+a.comparable+'/'+a.candidates+' fenêtres comparables, '+a.filesWithComparable+' séances.','Médiane par séance puis entre séances : '+(v.driftPercent===null?'moins de 3 séances admissibles':v.driftPercent+' % | écart FC '+v.hrDelta+' bpm | puissance '+v.meanPower+' W | cadence '+v.meanCadence+' tr/min'));}return out.join('\n')+'\n\n'+JSON.stringify(publicReport(r),null,2);}
