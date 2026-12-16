// MAP-02 / ARC-04: read-only presentation of a prepared ascent and effective prescription.
// The caller must establish the same route-distance reference and reliable forward progress.
// No GPS observation, speech, prescription, route modification or independent cadence grid.
const finite=Number.isFinite,token=x=>typeof x==='string'&&x.length>0&&x.length<=128;
const validTarget=x=>x===null||x&&finite(x.low)&&finite(x.high)&&x.low>=20&&x.high<=220&&x.high>=x.low;
export function createAscentDisplay(plan){
 if(!token(plan?.routeKey)||!token(plan?.prescriptionId)||!token(plan?.distanceBasis)||!Array.isArray(plan.climbs)||plan.climbs.length>1000)throw Error('invalid-plan');
 const seen=new Set();let end=-1;
 const climbs=plan.climbs.map(c=>{
  if(!token(c.id)||seen.has(c.id)||!finite(c.startM)||!finite(c.endM)||c.startM<0||c.endM<=c.startM||c.startM<end||c.profileReliable!==true||!Array.isArray(c.profile)||c.profile.length<2||c.profile.length>10000)throw Error('invalid-climb');
  seen.add(c.id);end=c.endM;
  let last=-1;const profile=c.profile.map(p=>{if(!finite(p.m)||p.m<=last||p.m<c.startM||p.m>c.endM||!finite(p.ele)||p.ele< -500||p.ele>9000)throw Error('invalid-profile');last=p.m;return {m:p.m,ele:p.ele}});
  if(profile[0].m!==c.startM||profile.at(-1).m!==c.endM)throw Error('incomplete-profile');
  return {id:c.id,startM:c.startM,endM:c.endM,profile};
 });
 const routeKey=plan.routeKey,prescriptionId=plan.prescriptionId,distanceBasis=plan.distanceBasis;
 const announced=new Set();let count=0,lastAt=null;
 const base=(status,target=null)=>({mode:'map',status,target,climb:null,announcementCandidate:null,voiceSent:false});
 function update({progress,target,now}={}){
  if(!finite(now)||lastAt!==null&&now<=lastAt)return base('invalid-clock');
  lastAt=now;
  const targetOK=target?.prescriptionId===prescriptionId&&target?.routeKey===routeKey&&target?.current===true&&validTarget(target.range);
  // A stale or wrong prescription must never be shown as active.
  const range=targetOK&&target.range?{low:target.range.low,high:target.range.high}:null;
  if(!progress||progress.routeKey!==routeKey||progress.distanceBasis!==distanceBasis||progress.reliable!==true||progress.direction!=='forward'||!finite(progress.alongM)||progress.alongM<0||!finite(progress.at)||now-progress.at<0||now-progress.at>=4000)return base('progress-unconfirmed',range);
  const x=progress.alongM,c=climbs.find(c=>x>=c.startM&&x<c.endM);
  if(c){count++;return {mode:'ascent',status:'active',target:range,climb:{id:c.id,remainingM:c.endM-x,profile:c.profile.map(p=>({...p})),positionM:x},announcementCandidate:null,voiceSent:false}}
  const next=climbs.find(c=>c.startM>x),distance=next?next.startM-x:null;
  if(next&&distance>=20&&distance<=50&&!announced.has(next.id)){
   announced.add(next.id);
   return {...base('approaching',range),announcementCandidate:{type:'ascent-approach',climbId:next.id,distanceM:distance}};
  }
  return base('map',range);
 }
 return {update,summary:()=>({climbs:climbs.length,ascentFrames:count,announcementCandidates:announced.size,voiceSent:false,coordinatesExported:false,routeGuidanceActive:false})};
}
