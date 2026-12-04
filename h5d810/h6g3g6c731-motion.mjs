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
 const fresh=()=>({windows:0,below:0,candidates:0,awaiting:0,unstable:0,confirmed:0,episodes:0,returns:0,confirmedSeconds:0,maxSpeed:null,lastSpeed:null,lastBearing:null,lastWindow:null,maxDistance:null,interruptions:0,lastInterruption:null});
 let diag=fresh(),lastConfirmedState=null;
 const state=()=>({...result});
 const diagnostic=()=>({...diag,lastWindow:diag.lastWindow?{...diag.lastWindow}:null});
 function begin(){diag=fresh();reset();}
 function interrupt(label){if(last){diag.interruptions++;diag.lastInterruption=label;}reset(label);}
 function reset(label='En attente de positions successives'){anchor=last=previous=null;lastConfirmedState=null;result={label,speed:null,bearing:null};}
 function push(f){
  if(!last){anchor=last={...f};return {ok:true};}
  const dt=(f.timestamp-last.timestamp)/1000;
  if(dt<=0)return {ok:false,reason:'ordre'};
  if(dt*1000>MOTION_LIMITS.gap){interrupt('Signal repris : nouvelle observation');anchor=last={...f};return {ok:true};}
  const step=displacement(last,f),uncertainty=last.accuracy+f.accuracy;
  if(step.metres>uncertainty+MOTION_LIMITS.maxSpeed*dt){interrupt('Saut de position : estimation suspendue');return {ok:false,reason:'saut'};}
  last={...f};const elapsed=(f.timestamp-anchor.timestamp)/1000;
  if(elapsed*1000<MOTION_LIMITS.window)return {ok:true};
  if(elapsed*1000>MOTION_LIMITS.maxWindow){interrupt('Intervalle trop long');anchor=last={...f};return {ok:true};}
  const d=displacement(anchor,f),radius=anchor.accuracy+f.accuracy;
  const threshold=Math.max(MOTION_LIMITS.minDistance,1.5*radius);
  const moving=d.metres>threshold;
  diag.windows++;diag[moving?'candidates':'below']++;diag.maxDistance=Math.max(diag.maxDistance??0,d.metres);diag.lastWindow={metres:d.metres,threshold,seconds:elapsed,decision:moving?'candidate':'sous le seuil'};
  const sample={moving,speed:d.metres/elapsed*3.6,bearing:d.bearing,elapsed};
  result={label:'Déplacement incertain',speed:null,bearing:null};
  if(!moving&&previous&&!previous.moving){result.label='Déplacement non discernable (immobilité possible)';if(lastConfirmedState==='moving')diag.returns++;lastConfirmedState='still';}
  if(moving&&previous?.moving){
   const consistent=angleDifference(sample.bearing,previous.bearing)<=MOTION_LIMITS.headingTolerance;
   if(consistent&&sample.speed<=90&&previous.speed<=90){result={label:'Déplacement estimé',speed:(sample.speed+previous.speed)/2,bearing:sample.bearing};
    const continuing=previous.confirmed===true;
    if(!continuing)diag.episodes++;
    diag.confirmed++;diag.confirmedSeconds+=elapsed+(continuing?0:previous.elapsed);
    // Une fenêtre déjà comptée ne peut pas être reprise après une interruption.
    diag.lastSpeed=result.speed;diag.maxSpeed=Math.max(diag.maxSpeed??0,result.speed);diag.lastBearing=result.bearing;
    diag.lastWindow.decision='confirmée';sample.confirmed=true;lastConfirmedState='moving';}
   else {result.label='Direction ou vitesse instable : estimation suspendue';diag.unstable++;diag.lastWindow.decision='direction ou vitesse instable';}
  }else if(moving){result.label='Déplacement possible : confirmation nécessaire';diag.awaiting++;diag.lastWindow.decision='confirmation nécessaire';}
  previous=sample;anchor={...f};return {ok:true};
 }
 function tick(now){if(last&&now-last.timestamp>=MOTION_LIMITS.gap)interrupt('Signal trop ancien pour estimer le déplacement');}
 return {push,reset,state,tick,diagnostic,begin,interrupt};
}
