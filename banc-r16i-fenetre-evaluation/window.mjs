// R16I — technical preflight of a preselected binary FIT and a prospective test window.
// A matching hash proves equality to an expected file, not the authenticity of the plan.
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {readFIT} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const E=631065600000;
export async function inspectTestWindow({raw,expectedHash,plan,now,active=()=>true}={}){
 ck(raw instanceof ArrayBuffer&&hex(expectedHash)&&int(now,0,4102444800000)&&active(),'invalid-input');
 ck(plan?.source==='simulation-fixture'&&['power-20','road-reference'].includes(plan.method)&&int(plan.createdAt,0,now)&&int(plan.startedAt,plan.createdAt,now)&&int(plan.startOffsetS,600,86400)&&plan.durationS===1200,'invalid-prospective-plan');
 const bytes=raw.slice(0);checkEnvelope(bytes);ck(await hash(bytes)===expectedHash&&active(),'hash-or-interruption');
 const m=readFIT(bytes),sessions=m.filter(x=>x.global===18);ck(sessions.length===1,'session-count');
 const s=sessions[0].fields;ck(s[5]===2&&int(s[2],0,0x7fffffff)&&int(s[7],1000,86400000),'session-invalid');
 const start=E+s[2]*1000,end=start+s[7],kind=classifyActivity(m).type,gate=chooseWindows(m);
 const base={schema:'R16I-window-preflight-v1',status:'technical-refusal',reason:null,kind,integrityVerified:true,timerMode:gate.mode,timerReason:gate.reason,descriptiveUseNotExcluded:true,windowQualified:false,protocolVerified:false,sensorProvenanceVerified:false,associationVerified:false,assessmentEligible:false,ftpWatts:null,activePrescription:false,reviewDateUpdated:false,simulation:true};
 const block=reason=>({...base,reason});
 if(start<plan.startedAt||localDay(start)!==localDay(plan.startedAt)||end>now)return block('session-time-mismatch');
 if(kind!==(plan.method==='power-20'?'indoor':'road'))return block('environment-mismatch');
 if(plan.method==='power-20'&&plan.startOffsetS<2700)return block('warmup-window-missing');
 if(!gate.strict)return block('strict-clock-required');
 const a=s[2]+plan.startOffsetS,b=a+plan.durationS,warm=plan.method==='power-20'?2700:0;
 if(!gate.windows.some(([l,r])=>a-warm>=l&&b<=r))return block('fixed-window-not-continuous');
 const rows=new Map();let previous=-1;
 for(const {fields:f} of m.filter(x=>x.global===20)){
  ck(active(),'interrupted');const t=f[253];
  if(!int(t,s[2],s[2]+Math.ceil(s[7]/1000))||t<=previous)return block('timestamp-ambiguous');
  previous=t;if(t>=a&&t<=b)rows.set(t,f);
 }
 if(rows.size!==1201)return block('samples-incomplete');
 for(let t=a;t<=b;t++){
  const f=rows.get(t);
  if(!f||!int(f[3],35,220))return block('heart-samples-incomplete');
  if(plan.method==='power-20'&&!int(f[7],0,2000))return block('power-samples-incomplete');
  if(plan.method==='road-reference'&&(!int(f[4],0,200)||!int(f[0],-1073741824,1073741824)||!int(f[1],-2147483648,2147483647)))return block('road-samples-incomplete');
 }
 if(plan.method==='power-20'&&![...rows.values()].some(f=>f[7]>0))return block('no-positive-power');
 ck(active(),'interrupted');return {...base,status:'technical-window-only',reason:'provenance-still-required',windowQualified:true};
}
export function publicSummary(r){return {schema:r.schema,status:r.status,reason:r.reason,timerMode:r.timerMode,timerReason:r.timerReason,integrityVerified:r.integrityVerified,windowQualified:r.windowQualified,protocolVerified:false,assessmentEligible:false,activePrescription:false,privateValuesExported:false,simulation:true}}
