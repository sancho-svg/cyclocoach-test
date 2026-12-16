// R13L: conservative, independent course estimate from successive positions.
// Never substitute a route bearing or a phone compass. Never present an estimate as native.
import {displacement,angleDifference} from '../gps-velo-v1/gpsvelo-v1-motion.mjs';
import {createCoursePresentation,COURSE_LIMITS as L} from '../banc-r12w-cap/course.mjs';
export const LIMITS=Object.freeze({gapMs:4000,minWindowMs:2500,maxWindowMs:8000,minDistance:8,uncertaintyFactor:1.5,maxAngle:30,maxSpeedRatio:2,maxPoints:32});
export function createCourseFallback(){
 const model=createCoursePresentation();let history=[],last=null,lastSeen=null,source=null,reason='waiting';
 const stats={native:0,estimated:0,held:0,jumps:0,rejected:0};
 const present=(r,s,why)=>({...r,source:r.current?s:null,lastSource:source,reason:why});
 function hold(now,why){stats.held++;reason=why;return present(model.update(null,now),null,why)}
 function update(p,now){
  const c=p?.coords,t=p?.timestamp,Q=LIMITS;
  if(!Number.isFinite(now)||!Number.isFinite(t)||now-t<0||now-t>=Q.gapMs||lastSeen!==null&&t<=lastSeen||!Number.isFinite(c?.latitude)||Math.abs(c.latitude)>75||!Number.isFinite(c?.longitude)||Math.abs(c.longitude)>180||!Number.isFinite(c?.accuracy)||c.accuracy<=0||c.accuracy>L.maxAccuracyM){
   stats.rejected++;history=[];return hold(now,'position-invalid');
  }
  lastSeen=t;const f={latitude:c.latitude,longitude:c.longitude,accuracy:c.accuracy,timestamp:t};
  if(last){const dt=t-last.timestamp;if(dt>Q.gapMs)history=[];else if(displacement(last,f).metres>last.accuracy+f.accuracy+L.maxSpeedMps*dt/1000){stats.jumps++;history=[];return hold(now,'jump')}}
  last=f;
  const speedMissing=c.speed===null||c.speed===undefined;
  if(!speedMissing&&(!Number.isFinite(c.speed)||c.speed<L.minSpeedMps||c.speed>L.maxSpeedMps)){history=[];return hold(now,'native-speed-ineligible')}
  history.push(f);history=history.filter(x=>t-x.timestamp<=2*Q.maxWindowMs).slice(-Q.maxPoints);
  if(Number.isFinite(c.heading)&&c.heading>=0&&c.heading<360&&!speedMissing){
   const r=model.update(p,now);if(r.current){source='native';reason='native';stats.native++;return present(r,source,reason)}
  }
  // Two adjacent displacement windows, each exceeding both endpoint uncertainty and minimum distance.
  // Choose the shortest coherent pair ending at the newest fix. No older extrapolation.
  for(let j=history.length-2;j>=1;j--){
   const b=history[j],dt2=t-b.timestamp;if(dt2<Q.minWindowMs)continue;if(dt2>Q.maxWindowMs)break;
   const d2=displacement(b,f),s2=d2.metres/(dt2/1000);
   if(d2.metres<=Math.max(Q.minDistance,Q.uncertaintyFactor*(b.accuracy+f.accuracy))||s2<L.minSpeedMps||s2>L.maxSpeedMps)continue;
   for(let i=j-1;i>=0;i--){
    const a=history[i],dt1=b.timestamp-a.timestamp;if(dt1<Q.minWindowMs)continue;if(dt1>Q.maxWindowMs)break;
    const d1=displacement(a,b),s1=d1.metres/(dt1/1000);
    if(d1.metres<=Math.max(Q.minDistance,Q.uncertaintyFactor*(a.accuracy+b.accuracy))||s1<L.minSpeedMps||s1>L.maxSpeedMps||Math.max(s1,s2)/Math.min(s1,s2)>Q.maxSpeedRatio||angleDifference(d1.bearing,d2.bearing)>Q.maxAngle)continue;
    // Reject a pair spanning a reversal or recent sideways drift. Check each consecutive step
    // when it is discernible above the reported uncertainty of its endpoints.
    const coherent=history.slice(i+1).every((x,k)=>{const prev=history[i+k],d=displacement(prev,x);return d.metres<=prev.accuracy+x.accuracy||angleDifference(d.bearing,d2.bearing)<=Q.maxAngle});
    if(!coherent)continue;
    const r=model.update({timestamp:t,coords:{...c,latitude:f.latitude,longitude:f.longitude,accuracy:f.accuracy,heading:d2.bearing,speed:s2}},now);
    if(r.current){source='estimated';reason='displacement-confirmed';stats.estimated++;return present(r,source,reason)}
   }
  }
  return hold(now,'displacement-unconfirmed');
 }
 function tick(now){if(last&&(!Number.isFinite(now)||now<last.timestamp||now-last.timestamp>=LIMITS.gapMs)){history=[];reason='position-stale';return present(model.update(null,now),null,reason)}return present(model.tick(now),source,reason)}
 return {update,tick,summary:()=>({...stats,coordinatesExported:false,terrainValidated:false})};
}
