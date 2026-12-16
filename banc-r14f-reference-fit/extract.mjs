// R14F: extract a preselected indoor reference interval from parsed FIT messages.
// No best-effort selection. The caller must qualify primary identity, sensor provenance
// and association with a protocol; this prototype cannot establish those from samples.
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
const FIT_EPOCH=631065600000,finite=Number.isFinite,integer=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b,token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
export function extractIndoorReference({mode,messages,meta,startOffsetS,durationS=1200}={}){
 if(mode!=='simulation'||!Array.isArray(messages)||messages.length>200000||!integer(startOffsetS,600,86400)||!integer(durationS,1200,7200)||durationS%60!==0)throw Error('invalid-input');
 const absent=reason=>({record:null,reason,simulation:true,fitIntegrityVerifiedHere:false});
 if(!meta||!['activityId','protocol','setup','powerDevice'].every(k=>token(meta[k]))||!['primary','archiveIntegrityVerified','protocolAssociationVerified','heartSensorVerified','powerMeasured','calibrationVerified','conditionsVerified'].every(k=>meta[k]===true)||!finite(meta.temperature)||meta.temperature< -10||meta.temperature>45)return absent('provenance-unconfirmed');
 if(classifyActivity(messages).type!=='indoor')return absent('not-indoor');
 const gate=chooseWindows(messages),s=messages.find(x=>x.global===18).fields,begin=s[2]+startOffsetS,end=begin+durationS;
 if(!gate.strict||gate.mode!=='strict'||!gate.windows.some(([a,b])=>begin-600>=a&&end<=b))return absent('clock-unqualified');
 const rows=messages.filter(m=>m.global===20).map(m=>m.fields),by=new Map();let last=-Infinity;
 for(const f of rows){const t=f[253];if(!Number.isSafeInteger(t)||t<=last)return absent('time-ambiguous');last=t;if(t>=begin&&t<=end)by.set(t,f)}
 if(by.size!==durationS+1)return absent('samples-incomplete');
 const valid=f=>f&&integer(f[3],35,220)&&integer(f[4],30,150)&&integer(f[7],40,1000);
 let total=[0,0,0],minute=[0,0,0],blocks=[];
 for(let t=begin;t<end;t++){
  const a=by.get(t),b=by.get(t+1);if(!valid(a)||!valid(b))return absent('sensor-invalid');
  for(const [i,k] of [3,4,7].entries()){const v=(a[k]+b[k])/2;minute[i]+=v;total[i]+=v}
  if((t-begin+1)%60===0){blocks.push(minute.map(v=>v/60));minute=[0,0,0]}
 }
 const [heart,cadence,workload]=total.map(x=>x/durationS);
 if(blocks.some(b=>Math.abs(b[2]/workload-1)>.05||Math.abs(b[1]-cadence)>5))return absent('workload-unstable');
 return {record:{activityId:meta.activityId,at:FIT_EPOCH+s[2]*1000,protocol:meta.protocol,setup:meta.setup,powerDevice:meta.powerDevice,kind:'indoor-power',durationS,temperature:meta.temperature,heart,cadence,workload,primary:true,quality:'strict',continuous:true,steady:true,coverage:1,heartSensorVerified:true,conditionsVerified:true,powerMeasured:true,calibrationVerified:true},reason:'qualified-simulation',simulation:true,fitIntegrityVerifiedHere:false};
}
