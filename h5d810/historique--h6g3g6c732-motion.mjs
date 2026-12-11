// C73.2 — observation expérimentale uniquement, sans décision de navigation ni persistance.
export const MOTION_LIMITS=Object.freeze({gap:5000,window:5000,maxWindow:12000,maxSpeed:25,headingTolerance:45,minDistance:8,slowMaxWindows:8,slowMinStep:2,slowStepFactor:.4,speedRatio:2.5});
const rad=Math.PI/180,R=6371000;
export function displacement(a,b){
 const p=a.latitude*rad,q=b.latitude*rad,d=q-p,l=(b.longitude-a.longitude)*rad;
 const h=Math.min(1,Math.max(0,Math.sin(d/2)**2+Math.cos(p)*Math.cos(q)*Math.sin(l/2)**2));
 return {metres:2*R*Math.asin(Math.sqrt(h)),bearing:(Math.atan2(Math.sin(l)*Math.cos(q),Math.cos(p)*Math.sin(q)-Math.sin(p)*Math.cos(q)*Math.cos(l))/rad+360)%360};
}
export function angleDifference(a,b){return Math.abs(((a-b+540)%360)-180);}
const thresholdFor=(a,b)=>Math.max(MOTION_LIMITS.minDistance,1.5*(a.accuracy+b.accuracy));
const coherent=(a,b)=>angleDifference(a,b)<=MOTION_LIMITS.headingTolerance;
const comparable=(a,b)=>a>0&&b>0&&Math.max(a,b)<=90&&Math.max(a,b)/Math.min(a,b)<=MOTION_LIMITS.speedRatio;
export function createMotionObserver(){
 let anchor=null,last=null,previous=null,history=[],confirmedUntil=null,result={label:'En attente de positions successives',speed:null,bearing:null};
 const fresh=()=>({windows:0,below:0,candidates:0,awaiting:0,unstable:0,confirmed:0,episodes:0,returns:0,confirmedSeconds:0,maxSpeed:null,lastSpeed:null,lastBearing:null,lastWindow:null,maxDistance:null,maxDistanceWindow:null,interruptions:0,lastInterruption:null,adaptiveAttempts:0,adaptiveConfirmed:0,fastConfirmed:0,lastMode:null,lastAdaptive:null});
 let diag=fresh(),lastConfirmedState=null;
 const state=()=>({...result});
 const diagnostic=()=>({...diag,lastWindow:diag.lastWindow?{...diag.lastWindow}:null,maxDistanceWindow:diag.maxDistanceWindow?{...diag.maxDistanceWindow}:null,lastAdaptive:diag.lastAdaptive?{...diag.lastAdaptive}:null});
 function begin(){diag=fresh();reset();}
 function interrupt(label){if(last){diag.interruptions++;diag.lastInterruption=label;}reset(label);}
 function reset(label='En attente de positions successives'){anchor=last=previous=null;history=[];confirmedUntil=null;lastConfirmedState=null;result={label,speed:null,bearing:null};}
 function confirm(sample,from,speed,bearing,mode){
  result={label:mode==='longue'?'Déplacement estimé (confirmation lente)':'Déplacement estimé',speed,bearing};
  if(previous?.confirmed!==true)diag.episodes++;
  diag.confirmed++;diag[mode==='longue'?'adaptiveConfirmed':'fastConfirmed']++;
  // Union temporelle des fenêtres confirmées, jamais de double comptage.
  const end=sample.end.timestamp,start=from.timestamp;
  diag.confirmedSeconds+=Math.max(0,end-Math.max(start,confirmedUntil??start))/1000;
  confirmedUntil=end;diag.lastSpeed=speed;diag.maxSpeed=Math.max(diag.maxSpeed??0,speed);diag.lastBearing=bearing;diag.lastMode=mode;
  sample.confirmed=true;lastConfirmedState='moving';
 }
 function adapt(sample){
  // Deux périodes contiguës, chacune constituée de 2, 3 ou 4 fenêtres courtes.
  // Toutes les petites fenêtres doivent apporter un déplacement récent et cohérent.
  // Pas de baisse du seuil géométrique : c'est la durée d'observation qui augmente.
  if(history.length<4)return false;
  for(const n of [2,3,4]){
   if(history.length<2*n)continue;
   const h=history.slice(-2*n),a=h[0].start,b=h[n-1].end,c=sample.end;
   const d1=displacement(a,b),d2=displacement(b,c),t1=(b.timestamp-a.timestamp)/1000,t2=(c.timestamp-b.timestamp)/1000;
   const th1=thresholdFor(a,b),th2=thresholdFor(b,c),s1=d1.metres/t1*3.6,s2=d2.metres/t2*3.6;
   const report={first:d1.metres,second:d2.metres,firstThreshold:th1,secondThreshold:th2,seconds:Math.min(t1,t2),decision:'sous le seuil long'};
   diag.adaptiveAttempts++;diag.lastAdaptive=report;
   // Fenêtres longues plafonnées à 24 s chacune (4 x ~5 s, tolérance de cadence GPS).
   if(t1>24||t2>24){report.decision='période trop longue';continue;}
   if(d1.metres<=th1||d2.metres<=th2)continue;
   if(!coherent(d1.bearing,d2.bearing)||!comparable(s1,s2)){report.decision='direction ou vitesse incohérente';continue;}
   if(!h.every(w=>w.metres>Math.max(MOTION_LIMITS.slowMinStep,MOTION_LIMITS.slowStepFactor*(w.start.accuracy+w.end.accuracy))&&coherent(w.bearing,d2.bearing))){report.decision='mouvement récent ou continu non confirmé';continue;}
   report.decision='confirmée';confirm(sample,a,(d1.metres+d2.metres)/(t1+t2)*3.6,d2.bearing,'longue');return true;
  }
  return false;
 }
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
  const d=displacement(anchor,f),threshold=thresholdFor(anchor,f),moving=d.metres>threshold;
  diag.windows++;diag[moving?'candidates':'below']++;
  diag.lastWindow={metres:d.metres,threshold,seconds:elapsed,decision:moving?'candidate':'sous le seuil'};
  if(diag.maxDistance===null||d.metres>diag.maxDistance){diag.maxDistance=d.metres;diag.maxDistanceWindow={...diag.lastWindow};}
  const sample={moving,speed:d.metres/elapsed*3.6,bearing:d.bearing,elapsed,metres:d.metres,start:anchor,end:{...f}};
  history.push(sample);if(history.length>MOTION_LIMITS.slowMaxWindows)history.shift();
  result={label:'Déplacement incertain',speed:null,bearing:null};
  if(moving&&previous?.moving){
   if(coherent(sample.bearing,previous.bearing)&&comparable(sample.speed,previous.speed)){
    confirm(sample,previous.start,(sample.metres+previous.metres)/(sample.elapsed+previous.elapsed)*3.6,sample.bearing,'courte');diag.lastWindow.decision='confirmée';
   }else{result.label='Direction ou vitesse instable : estimation suspendue';diag.unstable++;diag.lastWindow.decision='direction ou vitesse instable';history=[sample];}
  }else if(moving){result.label='Déplacement possible : confirmation nécessaire';diag.awaiting++;diag.lastWindow.decision='confirmation nécessaire';}
  else if(!adapt(sample)&&previous&&!previous.moving){
   result.label='Déplacement non discernable (immobilité possible)';if(lastConfirmedState==='moving')diag.returns++;lastConfirmedState='still';
  }
  previous=sample;anchor={...f};return {ok:true};
 }
 function tick(now){if(last&&now-last.timestamp>=MOTION_LIMITS.gap)interrupt('Signal trop ancien pour estimer le déplacement');}
 return {push,reset,state,tick,diagnostic,begin,interrupt};
}
