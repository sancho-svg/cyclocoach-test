// C73: observation indicative, jamais une décision de guidage. Mémoire bornée, sans persistance.
export const MOTION_LIMITS=Object.freeze({gap:5000,window:5000,maxWindow:12000,maxSpeed:25,headingTolerance:45,minDistance:8});
const rad=Math.PI/180,R=6371000;
export function displacement(a,b){
 const p=a.latitude*rad,q=b.latitude*rad,d=q-p,l=(b.longitude-a.longitude)*rad;
 const h=Math.min(1,Math.max(0,Math.sin(d/2)**2+Math.cos(p)*Math.cos(q)*Math.sin(l/2)**2));
 const metres=2*R*Math.asin(Math.sqrt(h));
 const bearing=(Math.atan2(Math.sin(l)*Math.cos(q),Math.cos(p)*Math.sin(q)-Math.sin(p)*Math.cos(q)*Math.cos(l))/rad+360)%360;
 return {metres,bearing};
}
export function angleDifference(a,b){return Math.abs(((a-b+540)%360)-180);}
export function createMotionObserver(){
 let anchor=null,last=null,previous=null,result={label:'En attente de positions successives',speed:null,bearing:null};
 const state=()=>({...result});
 function reset(label='En attente de positions successives'){anchor=last=previous=null;result={label,speed:null,bearing:null};}
 function push(f){
  if(!last){anchor=last={...f};return {ok:true};}
  const dt=(f.timestamp-last.timestamp)/1000;
  if(dt<=0)return {ok:false,reason:'ordre'};
  if(dt*1000>MOTION_LIMITS.gap){reset('Signal repris : nouvelle observation');anchor=last={...f};return {ok:true};}
  const step=displacement(last,f),uncertainty=last.accuracy+f.accuracy;
  if(step.metres>uncertainty+MOTION_LIMITS.maxSpeed*dt){reset('Saut de position : estimation suspendue');return {ok:false,reason:'saut'};}
  last={...f};const elapsed=(f.timestamp-anchor.timestamp)/1000;
  if(elapsed*1000<MOTION_LIMITS.window)return {ok:true};
  if(elapsed*1000>MOTION_LIMITS.maxWindow){reset('Intervalle trop long');anchor=last={...f};return {ok:true};}
  const d=displacement(anchor,f),radius=anchor.accuracy+f.accuracy;
  const moving=d.metres>Math.max(MOTION_LIMITS.minDistance,1.5*radius);
  const sample={moving,speed:d.metres/elapsed*3.6,bearing:d.bearing};
  result={label:'Déplacement incertain',speed:null,bearing:null};
  if(!moving&&previous&&!previous.moving)result.label='Déplacement non discernable (immobilité possible)';
  if(moving&&previous?.moving){
   const consistent=angleDifference(sample.bearing,previous.bearing)<=MOTION_LIMITS.headingTolerance;
   if(consistent&&sample.speed<=90&&previous.speed<=90){result={label:'Déplacement estimé',speed:(sample.speed+previous.speed)/2,bearing:sample.bearing};}
   else result.label='Direction ou vitesse instable : estimation suspendue';
  }else if(moving)result.label='Déplacement possible : confirmation nécessaire';
  previous=sample;anchor={...f};return {ok:true};
 }
 function tick(now){if(last&&now-last.timestamp>=MOTION_LIMITS.gap)reset('Signal trop ancien pour estimer le déplacement');}
 return {push,reset,state,tick};
}
