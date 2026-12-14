// R4-P11 — qualification expérimentale, sans attribution réelle ni correction des FIT.
import {fingerprint} from './association.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===k.slice().sort().join(',');
const id=x=>typeof x==='string'&&/^fixture-[a-zA-Z0-9_-]{1,80}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=0&&x<=4102444800000;
// Test limits only, not claims about hardware accuracy.
export const CLOCK_LIMITS=Object.freeze({wallJumpMs:250,maxSampleGapMs:10000,maxBracketMs:50,maxOffsetWidthMs:2000,minPairSeparationMs:60000,maxPairCount:32,maxSampleCount:20000});
// Wall reads bracket a monotonic reading. This only tests local clock continuity.
export async function inspectLocalClock(input){
 const c=structuredClone(input),L=CLOCK_LIMITS;
 check(exact(c,['mode','sessionId','clockId','samples'])&&c.mode==='simulation'&&id(c.sessionId)&&id(c.clockId)&&Array.isArray(c.samples)&&c.samples.length>=2&&c.samples.length<=L.maxSampleCount,'Témoins fictifs requis');
 let prev=null,base=null;const issues=[];
 for(const [i,s] of c.samples.entries()){
  check(exact(s,['beforeMs','afterMs','monoMs','originMs'])&&ms(s.beforeMs)&&ms(s.afterMs)&&Number.isFinite(s.monoMs)&&s.monoMs>=0&&s.monoMs<=86400000&&Number.isFinite(s.originMs)&&s.originMs>=0&&s.originMs<=4102444800000,'Échantillon invalide');
  const lo=s.beforeMs-s.monoMs,hi=s.afterMs-s.monoMs;
  if(s.afterMs<s.beforeMs||s.afterMs-s.beforeMs>L.maxBracketMs)issues.push({i,reason:'invalid-wall-bracket'});
  if(prev){if(s.originMs!==prev.originMs)issues.push({i,reason:'clock-origin-changed'});if(s.monoMs<=prev.monoMs)issues.push({i,reason:'monotonic-not-increasing'});else if(s.monoMs-prev.monoMs>L.maxSampleGapMs)issues.push({i,reason:'sampling-gap'});if(lo>base.hi+L.wallJumpMs||hi<base.lo-L.wallJumpMs)issues.push({i,reason:'wall-clock-shift'});}
  else base={lo,hi};prev=s;
 }
 const body={schema:'R4-P11-local-v1',mode:'simulation',sessionId:c.sessionId,clockId:c.clockId,sourceHash:await fingerprint(c),status:issues.length?'unqualified':'locally-consistent-in-simulation',issues,firstMs:c.samples[0].beforeMs,lastMs:c.samples.at(-1).afterMs,provesCrossDeviceSync:false,learningEligible:false};
 return {...body,proofHash:await fingerprint(body)};
}
// Paired event ranges must originate in distinct, independently provided witnesses.
// This models a future evidence contract, not authentication or a physical synchronization measurement.
export async function inspectPairedClocks({localInput,localHead,binding,pairs,pairsHead}){
 const local=await inspectLocalClock(localInput),p=structuredClone(pairs),b=structuredClone(binding),L=CLOCK_LIMITS;
 check(hash(localHead)&&local.proofHash===localHead,'Ancre horloge locale non concordante');
 check(exact(b,['sessionId','journalHead','fileSha256'])&&id(b.sessionId)&&b.sessionId===local.sessionId&&hash(b.journalHead)&&hash(b.fileSha256),'Association fictive invalide');
 check(Array.isArray(p)&&p.length<=L.maxPairCount&&hash(pairsHead)&&await fingerprint({binding:b,pairs:p})===pairsHead,'Ancre témoins non concordante');
 const ids=new Set(),phoneSources=new Set(),fitSources=new Set();let previous=null,lo=-Infinity,hi=Infinity;const issues=[];
 for(const q of p){
  check(exact(q,['eventId','phoneRange','fitRange','phoneSourceHash','fitSourceHash'])&&id(q.eventId)&&!ids.has(q.eventId)&&hash(q.phoneSourceHash)&&hash(q.fitSourceHash)&&q.phoneSourceHash!==q.fitSourceHash&&!phoneSources.has(q.phoneSourceHash)&&!fitSources.has(q.fitSourceHash),'Témoin dupliqué ou non distinct');ids.add(q.eventId);phoneSources.add(q.phoneSourceHash);fitSources.add(q.fitSourceHash);
  for(const a of [q.phoneRange,q.fitRange])check(Array.isArray(a)&&a.length===2&&a.every(ms)&&a[1]>=a[0],'Bornes témoins invalides');
  if(q.phoneRange[0]<local.firstMs||q.phoneRange[1]>local.lastMs)issues.push('outside-local-observation');
  if(previous&&(q.phoneRange[0]<=previous.phoneRange[1]||q.fitRange[0]<=previous.fitRange[1]))issues.push('event-order-conflict');
  lo=Math.max(lo,q.phoneRange[0]-q.fitRange[1]);hi=Math.min(hi,q.phoneRange[1]-q.fitRange[0]);previous=q;
 }
 if(local.status!=='locally-consistent-in-simulation')issues.push('local-clock-unqualified');
 if(p.length<2)issues.push('insufficient-pairs');
 else if(p.at(-1).phoneRange[0]-p[0].phoneRange[1]<L.minPairSeparationMs||p.at(-1).fitRange[0]-p[0].fitRange[1]<L.minPairSeparationMs)issues.push('insufficient-span');
 if(lo>hi)issues.push('inconsistent-offset');else if(hi-lo>L.maxOffsetWidthMs)issues.push('uncertainty-too-wide');
 const body={schema:'R4-P11-paired-v1',mode:'simulation',binding:b,localHead,pairsHead,status:issues.length?'unqualified':'compatible-offset-in-simulation',issues,offsetRangeMs:issues.length?null:[lo,hi],appliedCorrectionMs:null,realSynchronizationProven:false,phaseAttributionAuthorized:false,officialScore:null,learningEligible:false};return {...body,proofHash:await fingerprint(body)};
}
export async function verifyClockEvidence(result,input){const fresh=await inspectPairedClocks(input);check(await fingerprint(result)===await fingerprint(fresh),'Preuve horloge périmée ou altérée');return fresh;}
