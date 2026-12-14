import {checkEnvelope} from '../a22-stockage-v3/a22v3--a09--fit-bridge.mjs';
import {readFIT} from '../a22-stockage-v3/a22v3--historique--fit.mjs';
const epoch=631065600, hash=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===k.slice().sort().join(',');
const validTime=x=>Number.isSafeInteger(x)&&x>=0&&x<=4102444800000;
export const stages=['start-before','start-after','pause-before','pause-after'];
export function inspectPhone(p){
 const issues=[];if(!exact(p,['schema','id','offline','interrupted','samples','markers'])||typeof p.id!=='string'||p.id.length>80||p?.schema!=='R4-clock-phone-v1'||!Array.isArray(p.samples)||p.samples.length<2||p.samples.length>2000||!Array.isArray(p.markers)||p.markers.length!==4||p.markers.some((m,i)=>!exact(m,['kind','wallMs','monoMs'])||m.kind!==stages[i]||!validTime(m.wallMs)||!Number.isFinite(m.monoMs))||p.interrupted!==false||p.offline!==true)throw Error('Témoin téléphone incomplet ou interrompu');
 let prev=null,base=null;for(const s of p.samples){if(!exact(s,['beforeMs','afterMs','monoMs','originMs'])||!validTime(s.beforeMs)||!validTime(s.afterMs)||!Number.isFinite(s.monoMs)||!Number.isFinite(s.originMs))throw Error('Échantillon invalide');const lo=s.beforeMs-s.monoMs,hi=s.afterMs-s.monoMs;if(s.afterMs<s.beforeMs||s.afterMs-s.beforeMs>50)issues.push('lecture locale imprécise');if(prev){if(s.originMs!==prev.originMs||s.monoMs<=prev.monoMs||s.monoMs-prev.monoMs>10000)issues.push('continuité locale non démontrée');if(lo>base.hi+250||hi<base.lo-250)issues.push('variation horloge locale')}else base={lo,hi};prev=s;}
 const m=p.markers;for(let i=0;i<m.length;i++){const x=m[i];if(x.wallMs-x.monoMs>base.hi+250||x.wallMs-x.monoMs<base.lo-250)issues.push('témoin horaire incohérent');if(i&&(x.wallMs<m[i-1].wallMs||x.monoMs<=m[i-1].monoMs))issues.push('ordre des témoins invalide');if(x.wallMs<p.samples[0].beforeMs||x.wallMs>p.samples.at(-1).afterMs||x.monoMs<p.samples[0].monoMs||x.monoMs>p.samples.at(-1).monoMs)issues.push('témoin hors observation');}
 if(m[2].monoMs-m[1].monoMs<60000)issues.push('durée insuffisante');
 const ranges=[[m[0].wallMs,m[1].wallMs],[m[2].wallMs,m[3].wallMs]];if(ranges.some(([a,b])=>b-a>10000))issues.push('encadrement manuel trop large');
 return {issues:[...new Set(issues)],ranges};
}
export async function inspectClockFit(buffer){
 const env=checkEnvelope(buffer),messages=readFIT(buffer),sessions=messages.filter(m=>m.global===18),events=messages.filter(m=>m.global===21&&m.fields[0]===0).map(m=>({type:m.fields[1],timestamp:m.fields[253]}));
 const issues=[];let ranges=null;if(sessions.length!==1||sessions[0].fields[5]!==2)issues.push('une session cycliste requise');
 if(events.length<2||events.some(e=>!Number.isSafeInteger(e.timestamp)||e.timestamp<0)||events[0]?.type!==0||![1,4].includes(events[1]?.type)||events.slice(2).some(e=>![1,4].includes(e.type))||events.some((e,i)=>i&&e.timestamp<events[i-1].timestamp))issues.push('séquence timer non prise en charge');
 if(!issues.length){const a=events[0].timestamp,b=events[1].timestamp,s=sessions[0].fields;if(b-a<60||!Number.isFinite(s[8])||Math.abs((b-a)*1000-s[8])>2000||!Number.isSafeInteger(s[2])||Math.abs(s[2]-a)>2)issues.push('durée ou départ FIT divergent');else ranges=[a,b].map(t=>[(t+epoch)*1000-1000,(t+epoch)*1000+1000]);}
 return {sha256:await hash(buffer),crcVerified:env.crcVerified,timerEvents:events.map(e=>({type:e.type,utcMs:Number.isSafeInteger(e.timestamp)?(e.timestamp+epoch)*1000:null})),ranges,issues};
}
export async function compareTrial(phone,buffer){const local=inspectPhone(phone),fit=await inspectClockFit(buffer);const issues=[...local.issues,...fit.issues];let offsetRangeMs=null;if(!issues.length){const limits=local.ranges.map(([a,b],i)=>[a-fit.ranges[i][1],b-fit.ranges[i][0]]),lo=Math.max(...limits.map(x=>x[0])),hi=Math.min(...limits.map(x=>x[1]));if(lo>hi)issues.push('décalages incompatibles');else {offsetRangeMs=[lo,hi];if(hi-lo>2000)issues.push('incertitude supérieure à 2 s')}}return {schema:'R4-clock-trial-v1',phone,fit,offsetRangeMs,issues,status:issues.length?'non-qualifie':'compatible-pour-ce-seul-essai',manualWitness:true,physicalSynchronizationProven:false,phaseAttributionAuthorized:false,learningEligible:false};}
