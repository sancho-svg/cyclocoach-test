import {inspectLocalFit,MAX_BYTES} from '../banc-r5-fit/fit-preview.mjs';
import {inspectCadences} from '../banc-r5-cadences/cadences.mjs';
// Pilot descriptive repeatability, not an optimal-cadence estimator.
export const POLICY=Object.freeze({maxFiles:12,maxBatchBytes:32*1024*1024,minSeconds:60,minBlocks:3,maxHeartDifference:5,minDays:3});
const slopes=['0 %','1–2 %','3–4 %','5–6 %','7–8 %','9–10 %','11 % et +'];
const bands=['1–59',...Array.from({length:12},(_,i)=>(60+5*i)+'–'+(64+5*i)),'120+'];
const round=x=>Math.round(x*100)/100;
const median=a=>{const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length?round(b.length%2?b[i]:(b[i-1]+b[i])/2):null;};
const check=(x,m)=>{if(!x)throw Error(m)};
const day=ms=>new Date(ms).toISOString().slice(0,10);
function good(g){return slopes.includes(g.slope)&&bands.includes(g.cadence)&&g.sampleSufficientForDisplay===true&&Number.isSafeInteger(g.seconds)&&g.seconds>=POLICY.minSeconds&&g.blocks>=POLICY.minBlocks&&g.heartSeconds===g.seconds&&Number.isFinite(g.heart)&&g.heart>=35&&g.heart<=220&&Number.isFinite(g.speedKmh)&&g.speedKmh>0&&(g.slope==='0 %'||Number.isFinite(g.vam)&&g.vam>0);}
export function describeRepeatability(reports){
 check(Array.isArray(reports)&&reports.length<=POLICY.maxFiles,'Lot hors périmètre');
 const seen=new Set(),sorted=[...reports].sort((a,b)=>a.preview.startMs-b.preview.startMs);
 const excluded={nonRoad:0,declaredOnly:0,noPair:0},pairs=new Map();
 let previousEnd=-1;
 for(const {preview:p,cadences:c} of sorted){
  check(p.crcVerified===true&&c.crcVerified===true&&typeof p.sha256==='string'&&/^[a-f0-9]{64}$/.test(p.sha256)&&!seen.has(p.sha256),'FIT dupliqué ou non vérifié');
  check(Number.isSafeInteger(p.startMs)&&Number.isSafeInteger(p.endMs)&&p.endMs>p.startMs&&p.startMs>=previousEnd,'Sessions temporellement superposées');
  seen.add(p.sha256);previousEnd=p.endMs;
  if(p.kind!=='road'||!c.eligible){excluded.nonRoad++;continue;}
  if(!['strict','provisional-interior'].includes(c.mode)){excluded.declaredOnly++;continue;}
  check((c.mode==='strict')===c.strictTimerVerified,'Mode temporel incohérent');
  const groups=c.summary.groups.filter(good),keys=new Set();for(const g of groups){const k=g.slope+'|'+g.cadence;check(!keys.has(k),'Groupe dupliqué');keys.add(k);}
  let found=false;
  for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
   let a=groups[i],b=groups[j];if(a.slope!==b.slope||Math.abs(a.heart-b.heart)>POLICY.maxHeartDifference)continue;
   if(bands.indexOf(a.cadence)>bands.indexOf(b.cadence))[a,b]=[b,a];
   if(bands.indexOf(b.cadence)-bands.indexOf(a.cadence)!==1||a.cadence==='1–59'||b.cadence==='120+')continue;
   const k=[c.mode,a.slope,a.cadence,b.cadence].join('|'),v=pairs.get(k)||{mode:c.mode,slope:a.slope,lower:a.cadence,higher:b.cadence,days:new Map(),rides:0};
   const date=day(p.startMs),d=v.days.get(date)||[];
   d.push({speed:b.speedKmh-a.speedKmh,vam:a.slope==='0 %'?null:b.vam-a.vam,heart:b.heart-a.heart});
   v.days.set(date,d);v.rides++;pairs.set(k,v);found=true;
  }
  if(!found)excluded.noPair++;
 }
 const summarize=a=>({median:median(a),positive:a.filter(x=>x>0).length,negative:a.filter(x=>x<0).length,equal:a.filter(x=>x===0).length});
 const candidates=[...pairs.values()].map(v=>{
  const days=[...v.days.values()].map(d=>({speed:median(d.map(x=>x.speed)),vam:v.slope==='0 %'?null:median(d.map(x=>x.vam)),heart:median(d.map(x=>x.heart))}));
  const sufficient=days.length>=POLICY.minDays;
  return {mode:v.mode,slope:v.slope,lower:v.lower,higher:v.higher,rides:v.rides,distinctUtcDays:days.length,sufficientForDescriptiveDisplay:sufficient,speedDeltaKmh:sufficient?summarize(days.map(x=>x.speed)):null,vamDelta:sufficient&&v.slope!=='0 %'?summarize(days.map(x=>x.vam)):null,heartDeltaBpm:sufficient?median(days.map(x=>x.heart)):null};
 });
 return {schema:'R7-repeatability-v1',files:reports.length,excluded,candidates,policy:{...POLICY},optimalCadence:null,gridChangeAuthorized:false,learningEligible:false,progressionProven:false,routeEquivalenceProven:false,persisted:false,limits:'Comparaisons descriptives intra-sortie, une médiane par date UTC. Différences = cadence haute moins cadence basse. FC moyenne proche ne signifie pas effort égal. Pente fine, vent, fatigue, puissance et parcours non contrôlés. Modes strict et provisoire séparés.'};
}
export async function inspectRepeatability(files,{active=()=>true}={}){
 check(Array.isArray(files)&&files.length>=1&&files.length<=POLICY.maxFiles&&files.every(b=>b instanceof Uint8Array&&b.length>=14&&b.length<=MAX_BYTES)&&files.reduce((s,b)=>s+b.length,0)<=POLICY.maxBatchBytes,'Lot FIT hors périmètre');
 const guard=()=>check(active(),'Interruption');guard();const copies=files.map(b=>b.slice()),reports=[];
 for(const raw of copies){guard();const preview=await inspectLocalFit(raw,{active}),cadences=await inspectCadences(raw,{active});guard();reports.push({preview,cadences});}
 return describeRepeatability(reports);
}
