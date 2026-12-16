// R14G: preselected road reference; no power estimate or unverified weather.
// Synthetic rehearsal, not a verified archive reader.
import {chooseWindows} from '../banc-r5-intervalles/intervals.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
import {records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {sampleRoute} from '../banc-r5-parcours/routes.mjs';
const EPOCH=631065600000,finite=Number.isFinite,range=(x,a,b)=>finite(x)&&x>=a&&x<=b,int=(x,a,b)=>Number.isInteger(x)&&range(x,a,b),token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const rad=x=>x*Math.PI/180;
function distance(a,b){const x=Math.sin(rad(b.lat-a.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(b.lon-a.lon)/2)**2;return 12742000*Math.asin(Math.sqrt(Math.min(1,Math.max(0,x))))}
export function extractRoadReference({mode,messages,meta,startOffsetS,durationS=1200}={}){
 if(mode!=='simulation'||!Array.isArray(messages)||messages.length>200000||!int(startOffsetS,600,86400)||!int(durationS,1200,7200)||durationS%60)throw Error('invalid-input');
 const absent=reason=>({record:null,reason,simulation:true,fitIntegrityVerifiedHere:false});
 if(!meta||!['activityId','protocol','setup'].every(k=>token(meta[k]))||!['primary','archiveIntegrityVerified','protocolAssociationVerified','heartSensorVerified','conditionsVerified','noDraftingConfirmed'].every(k=>meta[k]===true)||meta.surface!=='dry')return absent('provenance-unconfirmed');
 if(classifyActivity(messages).type!=='road')return absent('not-road');
 const gate=chooseWindows(messages),s=messages.find(x=>x.global===18).fields,begin=s[2]+startOffsetS,end=begin+durationS;
 if(!gate.strict||gate.mode!=='strict'||!gate.windows.some(([a,b])=>begin-600>=a&&end<=b))return absent('clock-unqualified');
 const weather=meta.weather;
 // Weather evidence is an explicit input for this exact interval, not inferred from FIT temperature.
 if(!weather||weather.sourceQualified!==true||weather.activityId!==meta.activityId||weather.fromMs!==EPOCH+begin*1000||weather.toMs!==EPOCH+end*1000||weather.complete!==true||!range(weather.temperature,-10,45)||!range(weather.headwind,-20,20)||!range(weather.crosswind,0,20))return absent('weather-unqualified');
 const all=records(messages);let last=-Infinity;const rr=[];
 for(const r of all){if(!Number.isSafeInteger(r.time)||r.time<=last)return absent('time-ambiguous');last=r.time;if(r.time>=begin&&r.time<=end)rr.push(r)}
 if(rr.length!==durationS+1||rr[0].time!==begin||rr.at(-1).time!==end)return absent('samples-incomplete');
 if(!rr.every(r=>range(r.hr,35,220)&&range(r.cadence,30,150)&&range(r.speed,5,45)&&range(r.distance,0,3e8)&&range(r.lat,-75,75)&&range(r.lon,-180,180)&&!(r.lat===0&&r.lon===0)&&range(r.alt,-500,9000)))return absent('sensor-invalid');
 const base=rr[0].distance,traceRows=rr.map(r=>({...r,distance:r.distance-base}));
 let total=[0,0,0],minute=[0,0,0],blocks=[],gpsLength=0;
 for(let i=0;i<durationS;i++){
  const a=traceRows[i],b=traceRows[i+1],dx=b.distance-a.distance,gps=distance(a,b);
  if(b.time-a.time!==1||!range(dx,.2,20)||gps>Math.max(20,dx*2+5)||Math.abs(b.alt-a.alt)>5)return absent('geometry-invalid');
  gpsLength+=gps;
  for(const [j,key] of ['hr','cadence','speed'].entries()){const v=(a[key]+b[key])/2;minute[j]+=v;total[j]+=v}
  if((i+1)%60===0){blocks.push(minute.map(v=>v/60));minute=[0,0,0]}
 }
 const [heart,cadence,workload]=total.map(v=>v/durationS),length=traceRows.at(-1).distance;
 if(!range(length,1000,300000)||Math.abs(gpsLength/length-1)>.15||Math.abs(length/(workload*durationS/3.6)-1)>.05)return absent('distance-inconsistent');
 if(blocks.some(b=>Math.abs(b[2]/workload-1)>.1||Math.abs(b[1]-cadence)>5))return absent('workload-unstable');
 const trace=sampleRoute(traceRows,length);if(trace.coverage<.95||!trace.samples[0]||!trace.samples.at(-1))return absent('trace-incomplete');
 return {record:{activityId:meta.activityId,at:EPOCH+s[2]*1000,protocol:meta.protocol,setup:meta.setup,kind:'road-speed',durationS,temperature:weather.temperature,headwind:weather.headwind,crosswind:weather.crosswind,surface:'dry',heart,cadence,workload,trace,primary:true,quality:'strict',continuous:true,steady:true,coverage:1,heartSensorVerified:true,conditionsVerified:true,noDraftingConfirmed:true},reason:'qualified-simulation',simulation:true,fitIntegrityVerifiedHere:false};
}
