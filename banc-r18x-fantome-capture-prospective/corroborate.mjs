// Independent corroboration only: the phone cannot repair or replace missing FIT points.
import {readFIT,records} from '../banc-r4p18/historique/a22v3--historique--fit.mjs';
import {checkEnvelope} from '../banc-r4p18/historique/a22v3--a11--fit-bridge.mjs';
import {classifyActivity} from '../banc-r4p18/historique/a22v3--historique--activity.mjs';
import {hash} from '../banc-r8f2-stockage/storage.mjs';
import {inspectGpsRecords} from '../banc-r17m-fantome-gps-lacunes/probe.mjs';
import {inspectStopIntervals} from '../banc-r17t-fantome-intervalles-arrets/intervals.mjs';
import {distance,inspectTrace} from './recorder.mjs';
const epoch=631065600000,finite=Number.isFinite,int=Number.isSafeInteger;
const gps=p=>finite(p.lat)&&finite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180&&!(p.lat===0&&p.lon===0)&&int(p.time);
const base={schema:'R18X-corroboration-v1',referenceApproved:false,routeIdentityProven:false,fullSessionReplayProven:false,privateValuesExported:false,combinedTraceCreated:false};
export async function corroborate(trace,raw,{sameRideConfirmed=false}={}){
 const q=inspectTrace(trace);
 const out={...base,status:'not-evaluable',reason:'unconfirmed-association',trace:q,originalPreserved:null,fitReplayCandidate:false,fitMotionStatus:'unknown',fitObserved:0,compared:0,matched:0,mismatched:0,quartersCovered:0,bracketed:false};
 if(sameRideConfirmed!==true)return out;
 if(!q.valid||!q.continuous)return {...out,reason:'phone-incomplete'};
 if(!(raw instanceof ArrayBuffer)||raw.byteLength<14||raw.byteLength>16*1024*1024)return {...out,reason:'fit-invalid'};
 let bytes=raw.slice(0),before=null;
 try{
  before=await hash(raw);checkEnvelope(bytes);
  const messages=readFIT(bytes),rows=records(messages),sessions=messages.filter(m=>m.global===18),s=sessions[0]?.fields;
  if(classifyActivity(messages).type!=='road'||sessions.length!==1||!int(s?.[2])||!int(s?.[7])||s[7]<60000||s[7]>86400000||!rows.length||rows.length>200000)return {...out,reason:'fit-session-invalid',originalPreserved:await hash(raw)===before};
  const start=epoch+s[2]*1000,end=start+s[7],p=trace.points;
  out.bracketed=p[0].t<=start&&p.at(-1).t>=end;
  if(!out.bracketed)return {...out,reason:'phone-does-not-bracket-fit',originalPreserved:await hash(raw)===before};
  let i=0,previous=-Infinity;const quarters=new Set();
  for(const r of rows){
   if(!int(r.time)||r.time<=previous)return {...out,reason:'fit-clock-uncertain',originalPreserved:await hash(raw)===before};
   previous=r.time;if(!gps(r))continue;
   const t=epoch+r.time*1000;if(t<start||t>end)continue;
   out.fitObserved++;
   while(i+1<p.length&&Math.abs(p[i+1].t-t)<=Math.abs(p[i].t-t))i++;
   if(Math.abs(p[i].t-t)>1500)continue;
   out.compared++;
   if(distance(r,p[i])<=20+p[i].accuracy){out.matched++;quarters.add(Math.min(3,Math.floor((t-start)*4/s[7])))}
   else out.mismatched++;
  }
  out.quartersCovered=quarters.size;
  const legacy=inspectGpsRecords(messages);
  out.fitReplayCandidate=legacy.observedReplayCandidate===true;
  out.fitMotionStatus=inspectStopIntervals(messages).status;
  out.originalPreserved=await hash(raw)===before;
  if(!out.originalPreserved)return {...out,reason:'fit-original-changed'};
  if(out.mismatched!==0)return {...out,reason:'spatial-disagreement'};
  if(out.fitObserved<30||out.compared/out.fitObserved<.95||out.quartersCovered!==4)return {...out,reason:'insufficient-independent-evidence'};
  return {...out,status:'candidate-for-manual-review',reason:'independent-concordance-only'};
 }catch{return {...out,reason:'fit-read-refused',originalPreserved:before===null?null:await hash(raw)===before}}
}
