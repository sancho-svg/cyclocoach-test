// R17C: stricter fixture matcher, indexed progress and conservative time range.
import {distance,ghostAt} from '../banc-r17a-fantome-chronologie/timeline.mjs';
const ck=(v,m)=>{if(!v)throw Error(m)},finite=Number.isFinite,range=(x,a,b)=>finite(x)&&x>=a&&x<=b,rad=x=>x*Math.PI/180;
export const policy=Object.freeze({accuracyM:10,corridorM:15,clockGapS:5,speedMps:30,backtrackM:5,ambiguityM:20,timeWidthS:8});
const lower=(p,s)=>{let l=0,h=p.length;while(l<h){const m=(l+h)>>1;if(p[m].alongM<s)l=m+1;else h=m}return l};
const upper=(p,s)=>{let l=0,h=p.length;while(l<h){const m=(l+h)>>1;if(p[m].alongM<=s)l=m+1;else h=m}return l};
function coordinate(p){return p&&range(p.lat,-90,90)&&range(p.lon,-180,180)&&!(p.lat===0&&p.lon===0)}
function project(p,a,b){
 const lon=x=>((x-p.lon+540)%360)-180,scale=111194.9266,cos=Math.cos(rad(p.lat));
 const ax=lon(a.lon)*scale*cos,ay=(a.lat-p.lat)*scale,bx=lon(b.lon)*scale*cos,by=(b.lat-p.lat)*scale;
 const dx=bx-ax,dy=by-ay,d2=dx*dx+dy*dy,f=d2?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/d2)):0;
 return {along:a.alongM+f*(b.alongM-a.alongM),error:Math.hypot(ax+f*dx,ay+f*dy)};
}
export function timeRange(t,min,max){
 ck(range(min,0,t.lengthM)&&range(max,min,t.lengthM),'progress-outside');
 const p=t.points;
 function at(s,last){const i=lower(p,s);if(p[i]?.alongM===s)return p[last?upper(p,s)-1:i].elapsedS;
 const a=p[i-1],b=p[i];ck(a&&b&&b.alongM>a.alongM,'progress-unqualified');return a.elapsedS+(s-a.alongM)/(b.alongM-a.alongM)*(b.elapsedS-a.elapsedS)}
 return {earliest:at(min,false),latest:at(max,true)};
}
export function createConservativeMatcher({mode,trace}={}){
 ck(mode==='simulation'&&trace?.schema==='R17A-ordered-trace-v1'&&trace.gaps?.length===0&&Array.isArray(trace.points)&&trace.points.length>=2&&trace.points.length<=200000&&range(trace.elapsedS,1,86400)&&range(trace.lengthM,1,400000),'fixture-required');
 const t=structuredClone(trace),p=t.points;
 ck(p[0].alongM===0&&p[0].elapsedS===0&&p.at(-1).alongM===t.lengthM&&p.at(-1).elapsedS===t.elapsedS,'endpoints-invalid');
 for(let i=0;i<p.length;i++){const a=p[i];ck(coordinate(a)&&range(a.alongM,0,t.lengthM)&&range(a.elapsedS,0,t.elapsedS),'point-invalid');if(i){const b=p[i-1];ck(a.alongM>=b.alongM&&a.elapsedS>b.elapsedS&&a.elapsedS-b.elapsedS<=5&&Math.abs(distance(a,b)-(a.alongM-b.alongM))<.1,'trace-invalid')}}
 let previous=null,state='idle';
 const out=(status,extra={})=>({status,deltaS:null,deltaRangeS:null,simulation:true,activePrescription:false,routeEquivalenceProven:false,...extra});
 function suspend(reason){state='suspended';return out(reason)}
 const valid=a=>coordinate(a)&&range(a.accuracy,.01,policy.accuracyM)&&range(a.elapsedS,0,86400);
 function start(a,{explicit=false}={}){
  ck(state==='idle','already-started');
  if(!explicit||!valid(a)||a.elapsedS!==0||distance(a,p[0])+a.accuracy>policy.corridorM)return suspend('start-unqualified');
  state='tracking';previous={along:0,fix:{...a}};return out('start-qualified',{alongM:0});
 }
 function observe(a){
  if(state!=='tracking')return out('comparison-suspended');
  if(!valid(a))return suspend('gps-unqualified');
  const dt=a.elapsedS-previous.fix.elapsedS;if(dt<=0||dt>policy.clockGapS)return suspend('clock-unqualified');
  const moved=distance(a,previous.fix),noise=a.accuracy+previous.fix.accuracy;
  if(moved>policy.speedMps*dt+noise)return suspend('movement-jump');
  const min=Math.max(0,previous.along-policy.backtrackM),max=Math.min(t.lengthM,previous.along+policy.speedMps*dt+noise);
  const candidates=[],begin=Math.max(0,lower(p,min)-1),end=Math.min(p.length-2,upper(p,max)-1);
  for(let i=begin;i<=end;i++){
   const q=project(a,p[i],p[i+1]);if(q.along>=min&&q.along<=max&&q.error+a.accuracy<=policy.corridorM)candidates.push(q);
  }
  if(!candidates.length)return suspend('off-route-or-order-unqualified');
  candidates.sort((a,b)=>a.error-b.error||a.along-b.along);
  const best=candidates[0],near=candidates.filter(q=>q.error<=best.error+a.accuracy);
  if(near.some(q=>Math.abs(q.along-best.along)>policy.ambiguityM))return suspend('ambiguous-segments');
  if(best.along-previous.along>moved+noise+policy.backtrackM)return suspend('progress-jump');
  if(best.along<previous.along-policy.backtrackM)return suspend('reverse-unqualified');
  const along=Math.max(previous.along,best.along);
  const lo=Math.max(0,Math.min(...near.map(q=>q.along))-a.accuracy),hi=Math.min(t.lengthM,Math.max(...near.map(q=>q.along))+a.accuracy);
  const tr=timeRange(t,lo,hi);previous={along,fix:{...a}};
  const ghost=ghostAt(t,a.elapsedS);
  const extra={alongM:along,ghostStatus:ghost.status,ghostPosition:ghost.position,segmentsInspected:Math.max(0,end-begin+1)};
  if(tr.latest-tr.earliest>policy.timeWidthS)return out('time-uncertain',extra);
  const deltaRangeS=[tr.earliest-a.elapsedS,tr.latest-a.elapsedS];
  // Never claim a lead or deficit if the interval spans zero.
  if(deltaRangeS[0]<=0&&deltaRangeS[1]>=0)return out('difference-uncertain',{...extra,deltaRangeS});
  return out('matched-fixture',{...extra,deltaRangeS,deltaS:(deltaRangeS[0]+deltaRangeS[1])/2});
 }
 return Object.freeze({start,observe,interrupt:()=>suspend('explicit-interruption')});
}
