// R7B: finer descriptive strata, derived from R5 block qualification. No prescription.
import {inspectLocalFit} from '../banc-r5-fit/fit-preview.mjs';
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const valid=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const round=x=>Math.round(x*100)/100;
const names=['Descente','0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +'];
const slope=g=>g<-.5?0:g<.5?1:g<2.5?2:g<4.5?3:g<6.5?4:g<8.5?5:g<10.5?6:7;
const band=c=>c<60?0:c>=120?13:1+Math.floor((c-60)/5);
const label=k=>k===0?'1–59':k===13?'120+':(55+5*k)+'–'+(59+5*k);
export function compareFineCadences(rows,windows,timer,active=()=>true){
 const counts=new Map();for(const r of rows)if(Number.isSafeInteger(r.time))counts.set(r.time,(counts.get(r.time)||0)+1);
 const unique=r=>Number.isSafeInteger(r.time)&&counts.get(r.time)===1;
 const groups=new Map();let block=[],meters=0,wi=0,geometrySeconds=0,acceptedSeconds=0;
 function reset(){block=[];meters=0;}
 for(let i=0;i<rows.length-1;i++){
  if(i%4096===0&&!active())throw Error('Interruption');
  const a=rows[i],b=rows[i+1],previous=wi;while(wi<windows.length&&windows[wi][1]<=a.time)wi++;if(wi!==previous)reset();
  const w=windows[wi],dx=b.distance-a.distance,dz=b.alt-a.alt;
  if(!w||!unique(a)||!unique(b)||b.time-a.time!==1||a.time<w[0]||b.time>w[1]||!valid(a.distance,0,3e8)||!valid(b.distance,0,3e8)||!valid(dx,.01,30)||!valid(a.alt,-500,9000)||!valid(b.alt,-500,9000)||Math.abs(dz)>5){reset();continue;}
  if(block.length&&block.at(-1).b!==a)reset();block.push({a,b,dz});meters+=dx;
  if(block.length>120){reset();continue;}if(meters<50)continue;
  const rise=block.reduce((s,p)=>s+p.dz,0),grade=100*rise/meters;
  if(Math.abs(grade)>30){reset();continue;}geometrySeconds+=block.length;
  const j=slope(grade),k=band(block[0].a.cadence);
  if(j===0||!block.every(({a,b})=>valid(a.cadence,1,200)&&valid(b.cadence,1,200)&&band(a.cadence)===k&&band(b.cadence)===k)){reset();continue;}
  // Require full HR coverage and one 5 bpm cell throughout the block.
  const values=block.flatMap(({a,b})=>[a.hr,b.hr]);
  if(!values.every(h=>valid(h,35,220))){reset();continue;}
  const hrCell=Math.floor(values[0]/5)*5;
  if(!values.every(h=>Math.floor(h/5)*5===hrCell)){reset();continue;}
  const gradeCell=Math.floor(grade*2)/2;
  const key=[j,k,gradeCell,hrCell].join('|'),v=groups.get(key)||{j,k,gradeCell,hrCell,blocks:0,seconds:0,meters:0,rise:0,hrSeconds:0,hrSum:0,pairedRise:0};
  v.blocks++;v.seconds+=block.length;v.meters+=meters;v.rise+=rise;acceptedSeconds+=block.length;
  for(const {a,b,dz} of block)if(valid(a.hr,35,220)&&valid(b.hr,35,220)){v.hrSeconds++;v.hrSum+=(a.hr+b.hr)/2;v.pairedRise+=dz;}
  groups.set(key,v);reset();
 }
 if(!active())throw Error('Interruption');
 return {geometrySeconds,acceptedSeconds,coveragePercent:round(acceptedSeconds/timer*100),groups:[...groups.values()].sort((a,b)=>a.j-b.j||a.k-b.k).map(v=>({slope:names[v.j],cadence:label(v.k),gradeCell:v.gradeCell,hrCell:v.hrCell,blocks:v.blocks,seconds:v.seconds,distanceMeters:round(v.meters),speedKmh:round(v.meters/v.seconds*3.6),vam:v.j>=2?round(v.rise/v.seconds*3600):null,heart:v.hrSeconds?round(v.hrSum/v.hrSeconds):null,heartSeconds:v.hrSeconds,vamPerHeart:v.j>=2&&v.hrSeconds&&v.pairedRise>0?round(v.pairedRise*3600/v.hrSum):null,sampleSufficientForDisplay:v.seconds>=60&&v.blocks>=3}))};
}
export async function inspectFineCadences(bytes,{active=()=>true}={}){
 const raw=bytes.slice(),p=await inspectLocalFit(raw,{active}),messages=readFIT(raw.buffer),gate=chooseWindows(messages),eligible=p.kind==='road';
 const summary=compareFineCadences(records(messages),eligible?gate.windows:[],p.timerSeconds,active);
 return {schema:'R7B-fine-cadences-v1',crcVerified:p.crcVerified,mode:gate.mode,strictTimerVerified:gate.strict,eligible,summary,optimalCadence:null,associationAuthorized:false,phaseAttributionAuthorized:false,officialScore:null,learningEligible:false,persisted:false};
}
export function diagnostic(v){return {ok:true,crcVerified:v.crcVerified,mode:v.mode,strictTimerVerified:v.strictTimerVerified,roadEligible:v.eligible,observationsAvailable:v.summary.acceptedSeconds>0,optimalCadenceDetermined:false,persisted:v.persisted,associationAuthorized:v.associationAuthorized,phaseAttributionAuthorized:v.phaseAttributionAuthorized,learningEligible:v.learningEligible};}
