// A09 — qualification descriptive, simulation exclusivement. Ne modifie pas les moteurs historiques.
import {checkEnvelope} from './a22v3--a09--fit-bridge.mjs';
const EPOCH=631065600, valid=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b, integer=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const rounded=x=>Math.round(x*100)/100;
const frac=(a,b)=>b>0?rounded(100*a/b):null;
function timerWindows(messages,start,end,timer){
 const events=messages.filter(m=>m.global===21&&m.fields[0]===0).map(m=>m.fields);
 let open=null,last=-1;const windows=[];
 for(const f of events){const t=f[253],type=f[1];if(!integer(t,start,end)||t<last)return {ok:false,reason:'Chronologie des événements timer invalide',windows:[]};last=t;
  if(type===0&&open===null&&(!windows.length||t>windows.at(-1)[1]))open=t;else if([1,4].includes(type)&&open!==null&&t>open){windows.push([open,t]);open=null;}else return {ok:false,reason:'Événements timer non pris en charge ou incomplets',windows:[]};}
 if(open!==null||!windows.length||windows.reduce((s,[a,b])=>s+b-a,0)!==timer)return {ok:false,reason:'Timer non reconstitué exactement',windows:[]};
 return {ok:true,reason:null,windows};
}
function geometryPair(a,b){const dx=b.distance-a.distance,dz=b.alt-a.alt;
 return valid(a.distance,0,3e6)&&valid(b.distance,0,3e6)&&valid(a.alt,-500,9000)&&valid(b.alt,-500,9000)&&valid(dx,.1,30)&&Math.abs(dz)<=Math.max(3,.35*dx);}
// Centred distance window, within a single uninterrupted moving series. No interpolation at boundaries.
function grades(rows,edges){const out=new Map();let start=0;
 while(start<rows.length-1){if(!edges[start]?.geometry){start++;continue;}let end=start+1;while(edges[end]?.geometry)end++;
  let lo=start,hi=start;
  for(let i=start;i<=end;i++){const p=rows[i];while(lo+1<i&&rows[lo+1].distance<=p.distance-25)lo++;while(hi<end&&rows[hi].distance<p.distance+25)hi++;
   const a=rows[lo],b=rows[hi],span=b.distance-a.distance;
   if(p.distance-a.distance<25||b.distance-p.distance<25||span<50||span>100||b.time-a.time>120)continue;
   const g=(b.alt-a.alt)/span*100;if(valid(g,-25,25))out.set(i,g);}
  start=end;}
 return out;
}
const summarize=(sum,n,timer)=>({mean:n?rounded(sum/n):null,seconds:n,coveragePercent:frac(n,timer)});
export function createFitQualification({mode,readFIT,records,classifyActivity,performanceAccumulator,matchedComparison,cadenceEvidence}={}){
 if(mode!=='simulation'||[readFIT,records,classifyActivity,performanceAccumulator,matchedComparison,cadenceEvidence].some(f=>typeof f!=='function'))throw Error('Simulation et moteurs historiques requis');
 function analyze(buffer){checkEnvelope(buffer);const messages=readFIT(buffer),rows=records(messages),sessions=messages.filter(m=>m.global===18);if(sessions.length!==1||!rows.length)throw Error('Une session avec relevés requise');
  const s=sessions[0].fields, start=s[2],elapsed=s[7]/1000,timer=s[8]/1000;
  if(s[5]!==2||!integer(start,0,0x7fffffff)||!valid(elapsed,1,86400)||!valid(timer,.001,elapsed))throw Error('Session cycliste incohérente');
  const activity=classifyActivity(messages),tw=timerWindows(messages,start,start+elapsed,timer), counts=new Map();let last=-1,missingTime=0;
  for(const p of rows){if(p.time===null){missingTime++;continue;}if(!integer(p.time,start,start+Math.ceil(elapsed))||p.time<last)throw Error('Chronologie des relevés incohérente');last=p.time;counts.set(p.time,(counts.get(p.time)??0)+1);}
  if(last===-1)throw Error('Aucun relevé horodaté');
  const duplicates=[...counts.values()].reduce((a,n)=>a+Math.max(0,n-1),0),unique=p=>p.time!==null&&counts.get(p.time)===1;
  const edges=[];let wi=0,observed=0,hrN=0,hrSum=0,cadN=0,cadSum=0,zeroCad=0,positiveN=0,positiveSum=0,speedN=0,speedSum=0,gradeN=0;
  const quality={missingTime,duplicates,nonConsecutive:0,outsideTimer:0,missingOrDuplicateTime:0};
  for(let i=0;i<rows.length-1;i++){const a=rows[i],b=rows[i+1];let edge=null;
   if(!unique(a)||!unique(b))quality.missingOrDuplicateTime++;
   else if(b.time-a.time!==1)quality.nonConsecutive++;
   else {while(wi<tw.windows.length&&tw.windows[wi][1]<=a.time)wi++;const w=tw.windows[wi];if(!w||a.time<w[0]||b.time>w[1])quality.outsideTimer++;
    else{observed++;edge={geometry:geometryPair(a,b)};
     if(valid(a.hr,35,220)&&valid(b.hr,35,220)){hrN++;hrSum+=(a.hr+b.hr)/2;}
     if(valid(a.cadence,0,200)&&valid(b.cadence,0,200)){cadN++;cadSum+=(a.cadence+b.cadence)/2;if(a.cadence===0&&b.cadence===0)zeroCad++;if(a.cadence>0&&b.cadence>0){positiveN++;positiveSum+=(a.cadence+b.cadence)/2;}}
     if(valid(a.speed,0,108)&&valid(b.speed,0,108)){speedN++;speedSum+=(a.speed+b.speed)/2;}
    }}edges.push(edge);
  }
  const slope=activity.type==='road'?grades(rows,edges):new Map();const acc=performanceAccumulator();let epoch=0,prev=-2;
  // Feed only continuous timer pairs with real endpoint observations, not synthetic interpolations.
  const frame=(i)=>{const p=rows[i],grade=slope.get(i)??null;return {mode:'simulation',trace:{sampleAt:(p.time+EPOCH)*1000,epoch},grade,heart:valid(p.hr,35,220)?p.hr:null,cadence:valid(p.cadence,0,200)?p.cadence:null,coachContext:{speed:valid(p.speed,0,100)?p.speed:null}};};
  for(let i=0;i<edges.length;i++){if(!edges[i])continue;if(slope.has(i)&&slope.has(i+1))gradeN++;
   // Same timestamp pair never crosses duplicate, pause, or missing record. Speed cross-check for road geometry.
   const a=rows[i],b=rows[i+1],dx=b.distance-a.distance, v=(a.speed+b.speed)/2;
   const pairOK=edges[i].geometry&&slope.has(i)&&slope.has(i+1)&&valid(a.speed,.1,100)&&valid(b.speed,.1,100)&&Math.abs(v-dx*3.6)<=Math.max(5,v*.25);
   if(!pairOK)continue;
   if(i!==prev+1){epoch++;acc.push(frame(i));}acc.push(frame(i+1));prev=i;
  }
  const performance=acc.summary();
  return {mode,activity:activity.type,startMs:(start+EPOCH)*1000,elapsedSeconds:elapsed,timerSeconds:timer,timerVerified:tw.ok,timerReason:tw.reason,observedSeconds:observed,coveragePercent:frac(observed,timer),quality,
   heart:summarize(hrSum,hrN,timer),cadence:{...summarize(cadSum,cadN,timer),zeroSeconds:zeroCad,positive:summarize(positiveSum,positiveN,timer)},speed:summarize(speedSum,speedN,timer),grade:{seconds:gradeN,coveragePercent:frac(gradeN,timer),source:'estimation altimétrique centrée, distance FIT ; non mesurée directement'},performance,
   pairedSeconds:performance.acceptedSeconds,pairedCoveragePercent:frac(performance.acceptedSeconds,timer),coachEligible:false,gridChangeAllowed:false,activated:false};
 }
 async function analyzeRegister(registry,doc){const projection=await registry.inspect(doc), reports=[];const used=new Set();
  for(const g of projection.groups){if(g.originalIds.includes(g.representative)&&/^[a-f0-9]{64}$/.test(g.representative)){if(used.has(g.representative))throw Error('Source FIT répétée');used.add(g.representative);const report=analyze(await registry.original(doc,g.representative));reports.push({id:g.representative,originalIds:[...g.originalIds],report});}}
  const chronological=reports.slice().sort((a,b)=>a.report.startMs-b.report.startMs||a.id.localeCompare(b.id));let end=-1,overlap=false;for(const x of chronological){if(x.report.startMs<end)overlap=true;end=Math.max(end,x.report.startMs+x.report.elapsedSeconds*1000);}
  const eligible=projection.pending.length||overlap?[]:chronological.filter(x=>x.report.timerVerified&&x.report.activity==='road'&&x.report.performance.acceptedSeconds>0).map(x=>({id:x.id,startMs:x.report.startMs,performance:x.report.performance}));
  const comparisons=[];for(let i=1;i<eligible.length;i++){const a=eligible[i-1],b=eligible[i];if(a.startMs<b.startMs)comparisons.push({a:a.id,b:b.id,groups:matchedComparison(a,b)});}
  return {mode,reports,comparisons,cadenceEvidence:cadenceEvidence(eligible),pending:projection.pending.length,selectedFitOverlap:overlap,uniqueCount:projection.uniqueCount,coachEligible:false,gridChangeAllowed:false,activated:false};
 }
 return Object.freeze({analyze,analyzeRegister});
}
