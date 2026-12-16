// R17B — experimental ordered projection. No active race, no route equivalence proof.
import {distance,ghostAt} from '../banc-r17a-fantome-chronologie/timeline.mjs';
export const policy=Object.freeze({maxAccuracyM:15,maxCrossTrackM:20,maxClockGapS:10,maxSpeedMps:30,maxBacktrackM:5,ambiguityM:20,maxTimeUncertaintyS:3});
const ck=(x,m)=>{if(!x)throw Error(m)},finite=Number.isFinite,range=(x,a,b)=>finite(x)&&x>=a&&x<=b,rad=x=>x*Math.PI/180;
function project(p,a,b){
 const lon=x=>((x-p.lon+540)%360)-180,scale=111194.9266,cos=Math.cos(rad(p.lat));
 const ax=lon(a.lon)*scale*cos,ay=(a.lat-p.lat)*scale,bx=lon(b.lon)*scale*cos,by=(b.lat-p.lat)*scale;
 const dx=bx-ax,dy=by-ay,d2=dx*dx+dy*dy,f=d2?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/d2)):0;
 return {along:a.alongM+f*(b.alongM-a.alongM),error:Math.hypot(ax+f*dx,ay+f*dy)};
}
export function timeAtProgress(trace,along){
 ck(range(along,0,trace.lengthM),'progress-outside');
 const p=trace.points;let i=0;
 while(i+1<p.length&&p[i+1].alongM<along)i++;
 let low,high;
 if(p[i].alongM===along){low=p[i].elapsedS;high=low;while(i+1<p.length&&p[i+1].alongM===along){i++;high=p[i].elapsedS}}
 else if(p[i+1]?.alongM===along){i++;low=p[i].elapsedS;high=low;while(i+1<p.length&&p[i+1].alongM===along){i++;high=p[i].elapsedS}}
 else{const a=p[i],b=p[i+1];ck(b&&b.alongM>a.alongM,'progress-unqualified');low=high=a.elapsedS+(along-a.alongM)/(b.alongM-a.alongM)*(b.elapsedS-a.elapsedS)}
 return {earliest:low,latest:high,ambiguous:high-low>policy.maxTimeUncertaintyS};
}
export function createMatcher({mode,trace}={}){
 ck(mode==='simulation'&&trace?.schema==='R17A-ordered-trace-v1'&&trace.gaps?.length===0&&trace.points?.length>=2&&trace.points[0].alongM===0&&trace.points.at(-1).alongM===trace.lengthM,'qualified-fixture-required');
 const t=structuredClone(trace);let previous=null,state='idle';
 const out=(status,extra={})=>({status,deltaS:null,simulation:true,activePrescription:false,routeEquivalenceProven:false,...extra});
 function suspend(reason){state='suspended';return out(reason)}
 const valid=p=>p&&range(p.lat,-90,90)&&range(p.lon,-180,180)&&!(p.lat===0&&p.lon===0)&&range(p.accuracy,0.01,policy.maxAccuracyM)&&range(p.elapsedS,0,86400);
 function start(p,{explicit=false}={}){
  ck(state==='idle','already-started');
  if(!explicit||!valid(p)||p.elapsedS!==0||distance(p,t.points[0])>policy.maxCrossTrackM)return suspend('start-unqualified');
  previous={along:0,elapsedS:0};state='tracking';return out('start-qualified',{alongM:0,deltaS:0});
 }
 function observe(p){
  if(state!=='tracking')return out('comparison-suspended');
  if(!valid(p))return suspend('gps-unqualified');
  const dt=p.elapsedS-previous.elapsedS;if(dt<=0||dt>policy.maxClockGapS)return suspend('clock-unqualified');
  const max=previous.along+policy.maxSpeedMps*dt+policy.maxAccuracyM,min=previous.along-policy.maxBacktrackM;
  const candidates=[];
  for(let i=0;i<t.points.length-1;i++){
   const a=t.points[i],b=t.points[i+1];if(b.alongM<min||a.alongM>max)continue;
   const q=project(p,a,b);if(q.error<=policy.maxCrossTrackM&&q.along>=min&&q.along<=max)candidates.push(q);
  }
  if(!candidates.length)return suspend('off-route-or-order-unqualified');
  candidates.sort((a,b)=>a.error-b.error||a.along-b.along);
  const best=candidates[0],near=candidates.filter(q=>q.error<=best.error+Math.min(p.accuracy,5));
  if(near.some(q=>Math.abs(q.along-best.along)>policy.ambiguityM))return suspend('ambiguous-segments');
  if(best.along<previous.along-policy.maxBacktrackM)return suspend('reverse-unqualified');
  const along=Math.max(previous.along,best.along),times=timeAtProgress(t,along);
  previous={along,elapsedS:p.elapsedS};
  const ghost=ghostAt(t,p.elapsedS);
  if(times.ambiguous)return out('historical-pause-ambiguous',{alongM:along,ghostStatus:ghost.status});
  // Positive means ahead at the same progress, not the distance between icons.
  const delta=(times.earliest+times.latest)/2-p.elapsedS;
  return out('matched-fixture',{alongM:along,deltaS:delta,ghostStatus:ghost.status,ghostPosition:ghost.position,uncertaintyS:times.latest-times.earliest});
 }
 return Object.freeze({start,observe,interrupt:()=>suspend('explicit-interruption')});
}
