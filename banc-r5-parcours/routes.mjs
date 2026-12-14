// Ordered route comparison, local and descriptive only. No map matching or proof of equivalence.
import {synthesize} from '../banc-r5-synthese/synthesis.mjs';
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
const valid=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const pos=r=>valid(r.lat,-90,90)&&valid(r.lon,-180,180)&&!(r.lat===0&&r.lon===0);
const rad=x=>x*Math.PI/180;
function distance(a,b){const x=Math.sin(rad(b.lat-a.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(b.lon-a.lon)/2)**2;return 12742000*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x))));}
const guard=active=>{if(!active())throw Error('Interruption')};
// 201 equally spaced positions, indexed by declared cumulative distance, not time.
export function sampleRoute(rows,length,active=()=>true){
 guard(active);const samples=Array(201).fill(null),counts=new Map();
 if(!valid(length,1000,300000))return {samples,coverage:0,length};
 for(const r of rows)if(Number.isSafeInteger(r.time))counts.set(r.time,(counts.get(r.time)||0)+1);
 let i=0,ambiguous=false,last=-1;for(const r of rows){if(valid(r.distance,0,3e8)){if(r.distance<last){ambiguous=true;break;}last=r.distance;}}
 if(ambiguous)return {samples,coverage:0,length};
 for(let j=0;j<rows.length-1;j++){
  if(j%4096===0)guard(active);const a=rows[j],b=rows[j+1];
  if(!valid(a.distance,0,length)||!valid(b.distance,0,length)||b.distance<=a.distance)continue;
  const dx=b.distance-a.distance,dt=b.time-a.time;
  const usable=pos(a)&&pos(b)&&Number.isSafeInteger(a.time)&&Number.isSafeInteger(b.time)&&counts.get(a.time)===1&&counts.get(b.time)===1&&dt>=1&&dt<=10&&dx<=100&&distance(a,b)<=Math.min(100,dx*2+15);
  while(i<201&&i*length/200<a.distance)i++;
  while(i<201&&i*length/200<=b.distance){if(usable){const f=(i*length/200-a.distance)/dx,dl=((b.lon-a.lon+540)%360)-180;samples[i]={lat:a.lat+f*(b.lat-a.lat),lon:((a.lon+f*dl+540)%360)-180};}i++;}
 }
 guard(active);return {samples,coverage:samples.filter(Boolean).length/201,length};
}
export function compareRoutes(a,b){
 const result={status:'insufficient-gps',sameDirectionCandidate:false,reverseDirectionCandidate:false,routeEquivalenceProven:false};
 if(a.coverage<.95||b.coverage<.95||!a.samples[0]||!a.samples[200]||!b.samples[0]||!b.samples[200])return result;
 if(Math.abs(a.length-b.length)/Math.max(a.length,b.length)>.05)return {...result,status:'length-different'};
 function match(reverse){let close=0,paired=0;for(let i=0;i<201;i++){const x=a.samples[i],y=b.samples[reverse?200-i:i];if(x&&y){paired++;if(distance(x,y)<=35)close++;}}
  return paired>=191&&close>=191&&distance(a.samples[0],b.samples[reverse?200:0])<=35&&distance(a.samples[200],b.samples[reverse?0:200])<=35;}
 const f=match(false),r=match(true);return {...result,status:f&&r?'direction-ambiguous':f?'similar-ordered-trace':r?'similar-reversed-trace':'no-match-at-pilot-threshold',sameDirectionCandidate:f&&!r,reverseDirectionCandidate:r&&!f};
}
export async function inspectRoutes(files,{active=()=>true}={}){
 const inputs=files.map(b=>b.slice()),v=await synthesize(inputs,{active});guard(active);
 let route={status:'two-road-fits-required',sameDirectionCandidate:false,reverseDirectionCandidate:false,routeEquivalenceProven:false};
 if(v.reports.length===2&&v.reports.every(r=>r.roadEligible)){
  const traces=inputs.map(b=>{const m=readFIT(b.buffer),s=m.find(x=>x.global===18).fields;return {start:s[2],trace:sampleRoute(records(m),s[9]/100,active)};}).sort((a,b)=>a.start-b.start);
  route=compareRoutes(traces[0].trace,traces[1].trace);
 }
 guard(active);return {schema:'R5-parcours-v1',synthesis:v,route,progressionProven:false,learningEligible:false,persisted:false};
}
export function diagnostic(v){return {ok:true,files:v.synthesis.reports.length,allCrcVerified:v.synthesis.reports.every(r=>r.preview.crcVerified),comparisonAvailable:!!v.synthesis.comparison?.common.length,...v.route,progressionProven:false,learningEligible:false,persisted:false};}
