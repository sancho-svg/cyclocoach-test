// R12V: independent presentation model, not a GPS or route matcher.
export const normalize=x=>((x%360)+360)%360;
export function createHeading(){
 let cap=null,angle=0,last=null;
 return {update(f){
  if(!f||!Number.isFinite(f.t)||last!==null&&f.t<=last)return {cap,angle,status:'held'};
  last=f.t;
  if(f.valid!==true||!Number.isFinite(f.heading)||f.heading<0||f.heading>=360||!Number.isFinite(f.speed)||f.speed<1.5||!Number.isFinite(f.accuracy)||f.accuracy<=0||f.accuracy>20)return {cap,angle,status:'held'};
  if(cap===null){cap=f.heading;angle=-cap}
  else {const delta=normalize(f.heading-cap+180)-180;angle-=delta;cap=f.heading}
  return {cap,angle,status:'accepted'};
 }};
}
export async function lockPortrait(doc,orientation){
 if(typeof orientation?.lock!=='function')return {status:'unsupported',locked:false};
 try{
  if(!doc.fullscreenElement){if(typeof doc.documentElement?.requestFullscreen!=='function')return {status:'fullscreen-unavailable',locked:false};await doc.documentElement.requestFullscreen()}
  await orientation.lock('portrait-primary');
  return {status:'api-accepted',locked:true};
 }catch{return {status:'refused',locked:false}}
}
