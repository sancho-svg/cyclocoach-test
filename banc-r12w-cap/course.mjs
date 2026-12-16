// R12W: GPS-derived actual course; planned route and physical device orientation never feed the presentation.
import {createHeading,normalize} from '../banc-r12v-orientation/orientation.mjs';
export const COURSE_LIMITS=Object.freeze({maxAgeMs:5000,futureToleranceMs:1000,maxAccuracyM:20,minSpeedMps:1.5,maxSpeedMps:25});
export function createCoursePresentation(){
 const model=createHeading();let last=null,lastState={cap:null,angle:0,arrowAngle:null,status:'unknown',current:false};
 function update(position,now){
  const c=position?.coords,t=position?.timestamp,L=COURSE_LIMITS;
  const valid=Number.isFinite(now)&&Number.isFinite(t)&&now-t>=-L.futureToleranceMs&&now-t<L.maxAgeMs&&Number.isFinite(c?.latitude)&&Math.abs(c.latitude)<=90&&Number.isFinite(c?.longitude)&&Math.abs(c.longitude)<=180&&Number.isFinite(c?.accuracy)&&c.accuracy>0&&c.accuracy<=L.maxAccuracyM&&Number.isFinite(c?.speed)&&c.speed>=L.minSpeedMps&&c.speed<=L.maxSpeedMps&&Number.isFinite(c?.heading)&&c.heading>=0&&c.heading<360;
  if(!valid||last!==null&&t<=last){lastState={...lastState,status:lastState.cap===null?'unknown':'held',current:false};return {...lastState}}
  last=t;const h=model.update({t,heading:c.heading,speed:c.speed,accuracy:c.accuracy,valid:true});
  // Screen bearing = true course + map rotation. Do not rotate the entire UI.
  lastState={...h,arrowAngle:h.cap===null?null:normalize(h.cap+h.angle),current:h.status==='accepted'};
  return {...lastState};
 }
 function tick(now){if(last===null||!Number.isFinite(now)||now-last>=COURSE_LIMITS.maxAgeMs){lastState={...lastState,status:lastState.cap===null?'unknown':'held',current:false}}return {...lastState}}
 return {update,tick};
}
