// Descriptive road-only slope blocks; no phase alignment or learning.
import {inspectLocalFit} from '../banc-r5-fit/fit-preview.mjs';
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const valid=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const round=x=>Math.round(x*100)/100;
const names=['Descente','0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +'];
const bin=g=>g<-.5?0:g<.5?1:g<2.5?2:g<4.5?3:g<6.5?4:g<8.5?5:g<10.5?6:7;
const empty=()=>({blocks:0,seconds:0,meters:0,rise:0,hrSum:0,hrSeconds:0,cadSum:0,cadSeconds:0,pairedRise:0,pairedSeconds:0,pairedHrSum:0});
export function summarize(rows,windows,timer,active=()=>true){
 const counts=new Map();for(const r of rows)if(r.time!==null)counts.set(r.time,(counts.get(r.time)||0)+1);
 const unique=r=>Number.isSafeInteger(r.time)&&counts.get(r.time)===1;
 const bins=names.map(empty);let block=[],meters=0,wi=0,discarded=0;
 function flush(){discarded+=block.length;block=[];meters=0;}
 for(let i=0;i<rows.length-1;i++){
  if(i%4096===0&&!active())throw Error('Interruption');
  const a=rows[i],b=rows[i+1],previousWindow=wi;while(wi<windows.length&&windows[wi][1]<=a.time)wi++;if(wi!==previousWindow)flush();
  const w=windows[wi],dx=b.distance-a.distance,dz=b.alt-a.alt;
  if(!w||!unique(a)||!unique(b)||b.time-a.time!==1||a.time<w[0]||b.time>w[1]||!valid(a.distance,0,3e8)||!valid(b.distance,0,3e8)||!valid(dx,.01,30)||!valid(a.alt,-500,9000)||!valid(b.alt,-500,9000)||Math.abs(dz)>5){flush();discarded++;continue;}
  if(block.length&&block.at(-1).b!==a)flush();block.push({a,b,dx,dz});meters+=dx;
  if(block.length>120){flush();continue;}
  if(meters<50)continue;
  const rise=block.reduce((s,p)=>s+p.dz,0),grade=100*rise/meters;
  if(Math.abs(grade)>30){flush();continue;}
  const k=bin(grade),v=bins[k];v.blocks++;v.seconds+=block.length;v.meters+=meters;v.rise+=rise;
  for(const p of block){const {a,b,dz}=p;if(valid(a.hr,35,220)&&valid(b.hr,35,220)){const h=(a.hr+b.hr)/2;v.hrSum+=h;v.hrSeconds++;if(k>=2){v.pairedRise+=dz;v.pairedSeconds++;v.pairedHrSum+=h;}}if(valid(a.cadence,0,200)&&valid(b.cadence,0,200)){v.cadSum+=(a.cadence+b.cadence)/2;v.cadSeconds++;}}
  block=[];meters=0;
 }
 flush();if(!active())throw Error('Interruption');
 const seconds=bins.reduce((s,v)=>s+v.seconds,0);
 return {seconds,coveragePercent:round(seconds/timer*100),discardedPairs:discarded,bins:bins.map((v,i)=>({label:names[i],blocks:v.blocks,seconds:v.seconds,distanceMeters:round(v.meters),speedKmh:v.seconds?round(v.meters/v.seconds*3.6):null,heart:v.hrSeconds?round(v.hrSum/v.hrSeconds):null,heartSeconds:v.hrSeconds,cadence:v.cadSeconds?round(v.cadSum/v.cadSeconds):null,cadenceSeconds:v.cadSeconds,vam:i>=2&&v.seconds?round(v.rise/v.seconds*3600):null,pairedSeconds:v.pairedSeconds,vamPerHeart:i>=2&&v.pairedSeconds&&v.pairedRise>0?round(v.pairedRise*3600/v.pairedHrSum):null}))};
}
export async function inspectSlopes(bytes,{active=()=>true}={}){
 const raw=bytes.slice(),p=await inspectLocalFit(raw,{active}),messages=readFIT(raw.buffer),gate=chooseWindows(messages);
 const eligible=p.kind==='road',summary=summarize(records(messages),eligible?gate.windows:[],p.timerSeconds,active);
 return {schema:'R5-pentes-v1',crcVerified:p.crcVerified,mode:gate.mode,strictTimerVerified:gate.strict,eligible,summary,associationAuthorized:false,phaseAttributionAuthorized:false,officialScore:null,learningEligible:false,persisted:false};
}
export function diagnostic(v){return {ok:true,crcVerified:v.crcVerified,mode:v.mode,strictTimerVerified:v.strictTimerVerified,roadEligible:v.eligible,observationsAvailable:v.summary.seconds>0,persisted:v.persisted,associationAuthorized:v.associationAuthorized,phaseAttributionAuthorized:v.phaseAttributionAuthorized,learningEligible:v.learningEligible};}
