import {inspectLocalFit,MAX_BYTES} from '../banc-r5-fit/fit-preview.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
import {POLICY} from '../banc-r7-cadences/repeatability.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
// Conditional common 1-second quantization bins, unknown phase of the session start.
// Closed bins are conservative envelopes, not proof of actual device rounding.
export function quantizationEnvelope(messages){
 const original=chooseWindows(messages),s=messages.find(x=>x.global===18).fields;
 const start=s[2],elapsed=s[7],timer=s[8];
 const fail=reason=>({compatible:false,reason,interiorSeconds:0,windows:[]});
 const events=messages.filter(m=>m.global===21&&m.fields[0]===0).map(m=>m.fields);
 if(!events.length)return fail('no-events');
 if(events.length>20000)return fail('too-many-events');
 const pairs=[];let open=null,previous=-1;
 for(let i=0;i<events.length;i++){
  const e=events[i],t=e[253],type=e[1];
  if(!int(t,start,start+Math.ceil(elapsed/1000))||t<previous)return fail('event-order-or-range');
  const relative=(t-start)*1000;
  if(relative>elapsed&&!(i===events.length-1&&[1,4].includes(type)&&elapsed%1000!==0))return fail('fractional-terminal-not-stop');
  if(type===0&&open===null)open=relative;
  else if([1,4].includes(type)&&open!==null&&relative>open){pairs.push([open,relative]);open=null;}
  else return fail('event-structure');
  previous=t;
 }
 if(open!==null||!pairs.length)return fail('unclosed-window');
 // Session-start phase x is shared by every bin. True event times in
 // [recorded_relative_ms-x, recorded_relative_ms+1000-x], intersected with session.
 let lo=0,hi=1000;const boundaries=[0,1000];
 for(const p of pairs)for(const t of p){lo=Math.max(lo,t-elapsed);hi=Math.min(hi,t+1000);boundaries.push(t,t+1000,t-elapsed,t+1000-elapsed);}
 if(lo>hi)return fail('empty-phase-range');
 const phases=[...new Set([lo,hi,...boundaries.filter(x=>x>=lo&&x<=hi)])];
 const bounds=x=>{
  let min=0,max=0,lastEnd=0;
  for(const [a,b] of pairs){
   const al=Math.max(0,a-x),au=Math.min(elapsed,a+1000-x),bl=Math.max(0,b-x),bu=Math.min(elapsed,b+1000-x);
   min+=Math.max(0,bl-au);
   // Maximal union: two windows whose quantization bins overlap can meet,
   // but the same real time cannot be counted twice.
   max+=Math.max(0,bu-Math.max(al,lastEnd));lastEnd=Math.max(lastEnd,bu);
  }
  return [min,max];
 };
 const limits=phases.map(bounds),minimum=Math.min(...limits.map(x=>x[0])),maximum=Math.max(...limits.map(x=>x[1]));
 if(timer<minimum||timer>maximum)return fail('outside-common-bin-model');
 const windows=pairs.map(([a,b])=>[start+a/1000+2,Math.min(start+b/1000-2,start+Math.floor(elapsed/1000))]).filter(([a,b])=>b>a);
 const interiorSeconds=windows.reduce((n,[a,b])=>n+b-a,0);
 if(!windows.length||interiorSeconds*1000>timer)return fail('no-safe-interior');
 return {compatible:true,reason:'conditional-bin-model',interiorSeconds,windows,originalMode:original.mode};
}
export function reviewTimer(messages){
 const original=chooseWindows(messages);
 if(original.mode!=='declared-only')return {originalMode:original.mode,originalReason:original.reason,status:'retained',candidateReason:null};
 if(!['outside-pilot-bound','event-in-fractional-end-second'].includes(original.reason))return {originalMode:original.mode,originalReason:original.reason,status:'not-candidate',candidateReason:'original-refusal-preserved'};
 const q=quantizationEnvelope(messages);
 return {originalMode:original.mode,originalReason:original.reason,status:q.compatible?'conditional-candidate':'not-candidate',candidateReason:q.reason};
}
export async function inspectFiles(files,{active=()=>true}={}){
 const chosen=Array.from(files??[]);
 check(chosen.length>=1&&chosen.length<=POLICY.maxFiles&&chosen.every(f=>int(f?.size,14,MAX_BYTES)&&typeof f.arrayBuffer==='function')&&chosen.reduce((n,f)=>n+f.size,0)<=POLICY.maxBatchBytes,'Lot FIT hors périmètre');
 const guard=()=>check(active(),'Interruption');const seen=new Set(),periods=[],rows=[];guard();
 for(const f of chosen){
  const b=await f.arrayBuffer();guard();check(b instanceof ArrayBuffer&&b.byteLength===f.size,'Taille incohérente');
  const raw=new Uint8Array(b),p=await inspectLocalFit(raw,{active});guard();
  check(p.crcVerified===true&&!seen.has(p.sha256),'FIT dupliqué ou non vérifié');seen.add(p.sha256);periods.push([p.startMs,p.endMs]);
  rows.push(p.kind==='road'?reviewTimer(readFIT(raw.buffer)):{originalMode:'non-road',originalReason:'non-road',status:'not-candidate',candidateReason:'non-road'});
 }
 periods.sort((a,b)=>a[0]-b[0]);check(periods.every((p,i)=>!i||p[0]>=periods[i-1][1]),'Sessions superposées');
 const originalModes={},outcomes={},reasons={},candidateReasons={};for(const r of rows){originalModes[r.originalMode]=(originalModes[r.originalMode]??0)+1;outcomes[r.status]=(outcomes[r.status]??0)+1;reasons[r.originalReason]=(reasons[r.originalReason]??0)+1;if(r.candidateReason)candidateReasons[r.candidateReason]=(candidateReasons[r.candidateReason]??0)+1;}
 guard();return {schema:'R7G-quantization-audit-v1',files:chosen.length,originalModes,outcomes,reasons,candidateReasons,clockPromotionAuthorized:false,learningEligible:false,gridChangeAuthorized:false,persisted:false};
}
export const diagnostic=r=>r;
export const lines=r=>JSON.stringify(r,null,2)+'\nCompatibilité conditionnelle uniquement. Aucune promotion de chronomètre ni modification de grille.';
