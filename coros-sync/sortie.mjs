// One explicitly selected Paris calendar day, road bicycle only. No raw fields or
// provider messages are sent to the UI. Do not fetch any links in a reply.
import {inspectFit} from '../banc-r21a-bilan-coros/fit-energy.mjs';
import {energy} from '../banc-r21a-bilan-coros/bilan.mjs';

export const paris=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',
 year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
export function dayOK(day,now=Date.now()){
 return typeof day==='string'&&/^20\d\d-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&
   new Date(day).toISOString().slice(0,10)===day&&day<=paris(now);
}
function text(result){
 if(result?.isError||!Array.isArray(result?.content))return '';
 const parts=result.content.filter(x=>x.type==='text');
 if(parts.length!==1||typeof parts[0].text!=='string'||parts[0].text.length>64000)return '';
 let str=parts[0].text.trim();
 if(str.startsWith('"')){
  try{str=JSON.parse(str)}catch{return ''}
 }
 return typeof str==='string'?str.replaceAll('\r',''):'';
}
function capture(s,re){
 const hits=[...s.matchAll(re)];return hits.length===1?hits[0]:null;
}
function duration(x){
 const m=/^(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)$/.exec(x);return m?3600*Number(m[1]??0)+60*Number(m[2])+Number(m[3]):null;
}
export function activity(result,day,now,sport=200){
 const s=text(result);
 const total=capture(s,/\((\d+) records?\)/gi);
 if(total?.[1]==='0'||/^No (?:sport |workout )?records\b/i.test(s))return 'AUCUNE';
 if(!total)return 'FORMAT-LISTE';
 if(total[1]!=='1'||result.nextCursor)return 'PLUSIEURS';
 const label=capture(s,/^\s*LabelId:\s*(\d{1,32})\s*\|\s*SportType:\s*(\d+)\s*$/gmi);
 const time=capture(s,/startTimestamp=(\d{10})\s*\|\s*endTimestamp=(\d{10})\b/g);
 if(!label||label[2]!==String(sport)||!time||/in progress|ongoing/i.test(s))return 'NON-QUALIFIEE';
 const start=Number(time[1])*1000,end=Number(time[2])*1000;
 if(paris(start)!==day||end<=start||end>now)return 'DATE-HEURE';
 return {labelId:label[1],sportType:sport,start,end};
}
function summary(result,item){
 const s=text(result);
 const km=capture(s,/^Distance:\s*([0-9]+(?:\.[0-9]+)?)\s*km\s*$/gmi);
 const active=duration(capture(s,/^Workout Time:\s*([\d:]+)\s*$/gmi)?.[1]);
 const elapsed=duration(capture(s,/^Total Time:\s*([\d:]+)\s*$/gmi)?.[1]);
 const calories=capture(s,/^Calories:\s*([\d.]+)\s*kcal\s*$/gmi);
 const absent=item.sportType===201&&!/^\s*Distance\s*:/mi.test(s);
 if(!absent&&(!km||!Number.isFinite(Number(km[1]))||!(Number(km[1])>0||item.sportType===201&&Number(km[1])===0)))return null;
 if(!active||!elapsed||active>elapsed||Math.abs(elapsed*1000-(item.end-item.start))>1500)return null;
 return {km:absent?null:Number(km[1]),active,elapsed,kcal:calories?Number(calories[1]):null};
}
function binary(result){
 if(result?.isError||!Array.isArray(result?.content))return null;
 const parts=result.content.filter(x=>x.type==='resource');
 if(parts.length!==1)return null;
 const b=parts[0].resource?.blob;
 if(typeof b!=='string'||b.length>4*Math.ceil(8*1024*1024/3)||!b.length||b.length%4!==0||!/^[a-zA-Z0-9+/]+={0,2}$/.test(b))return null;
 const bytes=atob(b);
 return Uint8Array.from(bytes,c=>c.charCodeAt(0)).buffer;
}
export async function oneRide(day,send,now=Date.now(),indoor=false){
 const sport=indoor===true?201:200;
 if(!dayOK(day,now))return {status:'DATE'};
 const date=day.replaceAll('-','');
 let stage='LISTE';
 try{
  const result=await send('querySportRecords',{startDate:date,endDate:date,sportTypeCodes:[sport],limit:2});
  if(!result||result.isError)return {status:'LISTE-REFUSEE'};
  const item=activity(result,day,now,sport);
  if(typeof item==='string')return {status:item};
  return readOne(item,send,now);
 }catch{return {status:stage+'-ECHEC'}}
}
export async function readOne(item,send,now,keep=false){
 let stage='RESUME';
 try{
  const sport=item.sportType;
  if(![200,201].includes(sport)||typeof item.labelId!=='string'||!/^\d{1,32}$/.test(item.labelId)||
   !Number.isSafeInteger(item.start)||!Number.isSafeInteger(item.end)||item.end<=item.start||
   !Number.isSafeInteger(now)||item.end>now)return {status:'DATE-HEURE'};
  const ref={labelId:item.labelId,sportType:sport};
  stage='RESUME';
  const response=await send('queryActivitySummary',ref);
  const info=summary(response,item);
  if(!info)return {status:'RESUME-INCOMPLET'};
  stage='FIT';
  const raw=await send('downloadActivityFitFiles',{...ref,limit:1});
  if(!raw||raw.isError)return {status:'FIT-REFUSE'};
  const buf=binary(raw);if(!buf)return {status:'FIT-FORMAT'};
  stage='INTEGRITE';
  const fit=await inspectFit(buf);
  const noDistance=sport===201&&fit.distanceCm===null&&(info.km===null||info.km===0);
  const distanceOK=Number.isSafeInteger(fit.distanceCm)&&info.km!==null&&Math.abs(fit.distanceCm/100000-info.km)<=.01001;
  if(fit.kind!==(sport===201?'indoor':'road')||fit.start!==item.start||Math.abs(fit.elapsed-(item.end-item.start))>1500||
   Math.abs(fit.elapsed-info.elapsed*1000)>1500||!fit.timer||fit.timer>fit.elapsed||
   Math.abs(fit.timer-info.active*1000)>1500||!(noDistance||distanceOK))return {status:'FIT-DIVERGENCE'};
  const e=energy(fit,{scope:'activity',unit:'kcal',kcal:info.kcal,signature:fit.signature});
  const status=e.status==='ok'?(e.source==='FIT+COROS'?'FIT-VERIFIE':'FIT-ENERGIE-PARTIELLE'):
    e.status==='conflict'?'FIT-ECART-KCAL':'FIT-SANS-KCAL';
  const extra={};
  if((sport===201||keep)&&status==='FIT-VERIFIE'){
   const source=text(response);
   const get=(re,max)=>{const n=Number(capture(source,re)?.[1]);return Number.isFinite(n)&&n>=0&&n<=max?n:null};
   extra.candidate={buf,fit,summary:{kcal:info.kcal,signature:fit.signature,id:ref.labelId,unit:'kcal',scope:'activity'},
    load:get(/^Training Load:\s*(\d+)\s*$/gmi,99999),aerobic:get(/^Aerobic TE:\s*(\d+(?:\.\d+)?)\s*$/gmi,5),
    anaerobic:get(/^Anaerobic TE:\s*(\d+(?:\.\d+)?)\s*$/gmi,5)};
  }
  return {status:noDistance&&status==='FIT-VERIFIE'?'FIT-SANS-DISTANCE':status,...extra,display:{distance:noDistance?null:fit.distanceCm/100000,seconds:Math.round(fit.timer/1000),
   records:fit.count,kcal:e.kcal,rate:e.perHour}};
 }catch{return {status:stage+'-ECHEC'}}
}
