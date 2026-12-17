// Local prospective acquisition. Only observed fixes; no synthesized coordinates.
export const policy=Object.freeze({accuracyM:15,ageMs:3000,gapMs:5000,clockDriftMs:2000,stationaryM:12,stationarySpeedMps:1,stationarySpanMs:2000,maxPoints:100000,maxDurationMs:24*3600000});
const finite=Number.isFinite,integer=Number.isSafeInteger;
export const validPoint=p=>p&&integer(p.t)&&p.t>0&&finite(p.lat)&&Math.abs(p.lat)<=90&&finite(p.lon)&&Math.abs(p.lon)<=180&&!(p.lat===0&&p.lon===0)&&finite(p.accuracy)&&p.accuracy>0&&p.accuracy<=policy.accuracyM&&(p.speed===null||(finite(p.speed)&&p.speed>=0));
export function distance(a,b){const r=Math.PI/180,d=(b.lat-a.lat)*r,l=(b.lon-a.lon)*r,h=Math.sin(d/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(l/2)**2;return 6371000*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))))}
export function normalizeFix(position,wall){const c=position?.coords,p={t:position?.timestamp,lat:c?.latitude,lon:c?.longitude,accuracy:c?.accuracy,speed:c?.speed??null};return validPoint(p)&&integer(wall)&&p.t<=wall&&wall-p.t<=policy.ageMs?p:null}
const knownReasons=new Set(['gap','clock','hidden','wake-lock','network','gps-error','storage','limit','end-uncertain','interrupted','stale-start']);
export function createRecorder(){
 let phase='idle',recent=[],points=[],rejected=0,startedAt=null,endedAt=null,clock=null,issues=new Set();
 const flag=reason=>{if(phase==='recording'&&knownReasons.has(reason))issues.add(reason)};
 function observe(position,wall,mono){
  if(phase!=='readying'&&phase!=='recording')return false;
  if(!integer(wall)||!finite(mono)||mono<0){flag('clock');return false}
  if(clock&&(mono<clock.mono||Math.abs((wall-clock.wall)-(mono-clock.mono))>policy.clockDriftMs)){flag('clock');recent=[]}
  clock={wall,mono};
  const p=normalizeFix(position,wall),last=recent.at(-1),prev=points.at(-1);
  if(!p||last&&p.t<=last.t||prev&&p.t<=prev.t||phase==='recording'&&p.t<=startedAt){rejected++;if(!p)recent=[];return false}
  if(last&&p.t-last.t>policy.gapMs)recent=[];
  recent.push(p);recent=recent.slice(-3);
  if(phase==='recording'){
   if(points.length>=policy.maxPoints||p.t-startedAt>policy.maxDurationMs){flag('limit');return false}
   if(prev&&p.t-prev.t>policy.gapMs||!prev&&p.t-startedAt>policy.gapMs)flag('gap');
   points.push(p);
  }
  return true;
 }
 function stationary(wall){
  return integer(wall)&&recent.length===3&&recent.at(-1).t<=wall&&wall-recent.at(-1).t<=policy.ageMs&&recent.at(-1).t-recent[0].t>=policy.stationarySpanMs&&recent.every(p=>(p.speed===null||p.speed<=policy.stationarySpeedMps)&&distance(p,recent[0])<=policy.stationaryM);
 }
 function prepare(){if(phase!=='idle')throw Error('wrong-phase');phase='readying'}
 function start(wall,explicit){if(phase!=='readying'||explicit!==true||!stationary(wall))return false;phase='recording';startedAt=wall;points=[];rejected=0;return true}
 function stop(wall,explicit){if(phase!=='recording'||explicit!==true||!integer(wall))return false;if(!stationary(wall))flag('end-uncertain');if(!points.length||wall-points.at(-1).t>policy.gapMs)flag('gap');if(wall<startedAt||points.at(-1)?.t>wall)flag('clock');endedAt=wall;phase='finished';return true}
 function snapshot(){return {schema:'R18X-phone-trace-v1',phase,startedAt,endedAt,points:points.map(p=>({...p})),rejected,issues:[...issues],referenceApproved:false}}
 return {prepare,observe,start,stop,stationary,flag,snapshot,phase:()=>phase,count:()=>points.length};
}
export function inspectTrace(trace){
 const zero={valid:false,continuous:false,points:0,maxGapMs:null};
 if(trace?.schema!=='R18X-phone-trace-v1'||trace.phase!=='finished'||!integer(trace.startedAt)||!integer(trace.endedAt)||trace.endedAt<=trace.startedAt||trace.endedAt-trace.startedAt>policy.maxDurationMs||!Array.isArray(trace.points)||trace.points.length<2||trace.points.length>policy.maxPoints||!Array.isArray(trace.issues)||trace.issues.some(r=>!knownReasons.has(r)))return zero;
 let last=trace.startedAt,max=0;
 for(const p of trace.points){if(!validPoint(p)||p.t<=last||p.t>trace.endedAt)return zero;max=Math.max(max,p.t-last);last=p.t}
 max=Math.max(max,trace.endedAt-last);
 return {valid:true,continuous:max<=policy.gapMs&&trace.issues.length===0,points:trace.points.length,maxGapMs:max};
}
