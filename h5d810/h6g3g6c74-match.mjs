// C74 — simulation de rapprochement à un tracé, sans GPS, routage ni stockage.
// Distances locales approximatives, domaine borné ; aucune preuve de route cyclable.
const R=6371000,rad=Math.PI/180,wrap=x=>((x+180)%360+360)%360-180;
export const MATCH_LIMITS=Object.freeze({on:25,off:45,maxAccuracy:30,maxAge:5000,maxGap:10000,maxSpeed:25,ambiguityAlong:45,offCount:3,offTime:6000,maxEdges:10000,maxEdge:2000});
const valid=p=>p&&Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=80&&Number.isFinite(p.longitude)&&Math.abs(p.longitude)<=180;
function vector(a,b){return [R*rad*wrap(b.longitude-a.longitude)*Math.cos(a.latitude*rad),R*rad*(b.latitude-a.latitude)];}
export function prepareTrace(parts){
 if(!Array.isArray(parts)||!parts.length)throw Error('Tracé absent');
 const edges=[];let total=0;
 for(let k=0;k<parts.length;k++){
  const part=parts[k];if(!Array.isArray(part)||part.length<2||part.some(p=>!valid(p)))throw Error('Segment absent, invalide ou hors domaine');
  let count=0;
  for(let i=1;i<part.length;i++){
   const a=part[i-1],b=part[i],v=vector(a,b),len=Math.hypot(...v);if(!len)continue;
   if(len>MATCH_LIMITS.maxEdge||edges.length>=MATCH_LIMITS.maxEdges)throw Error('Tracé hors domaine du pilote');
   edges.push({a:{...a},b:{...b},len,start:total,part:k});total+=len;count++;
  }
  if(!count)throw Error('Segment sans déplacement');
 }
 return {edges,total};
}
export function project(edge,fix){
 const a=vector(fix,edge.a),b=vector(fix,edge.b),dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy;
 if(!den)return null;
 const t=Math.max(0,Math.min(1,-(a[0]*dx+a[1]*dy)/den));
 return {distance:Math.hypot(a[0]+t*dx,a[1]+t*dy),along:edge.start+t*edge.len,part:edge.part};
}
export function createMatcher(parts){
 const route=prepareTrace(parts),L=MATCH_LIMITS;let last=-Infinity,anchor=null,off=null;
 const state=(status,extra={})=>({status,distance:null,progress:null,remaining:null,part:null,candidates:0,offCount:0,...extra});
 let current=state('attente');
 const reset=()=>{last=-Infinity;anchor=null;off=null;return current=state('attente');};
 function suspend(reason='signal indisponible'){anchor=null;off=null;return current=state(reason);}
 function tick(now){if(!Number.isFinite(now)||now-last>=L.maxAge)return suspend();return current;}
 function push(fix,now){
  if(!valid(fix)||!Number.isFinite(fix.accuracy)||fix.accuracy<=0||fix.accuracy>L.maxAccuracy||!Number.isFinite(fix.timestamp)||!Number.isFinite(now)||now-fix.timestamp>=L.maxAge||fix.timestamp>now||fix.timestamp<=last)return suspend('position inutilisable');
  const gap=fix.timestamp-last;last=fix.timestamp;if(gap>=L.maxAge){anchor=null;off=null;}
  // Projection locale uniquement : ne pas projeter une branche très éloignée du point (notamment antiméridien).
  const candidates=[];let distant=Infinity;
  for(const edge of route.edges){
   const av=vector(fix,edge.a),bv=vector(fix,edge.b),near=Math.min(Math.hypot(...av),Math.hypot(...bv));
   if(near>5000){distant=Math.min(distant,near-edge.len);continue;}
   const c=project(edge,fix);if(c)candidates.push(c);
  }
  candidates.sort((a,b)=>a.distance-b.distance);const best=candidates[0],d=best?.distance??null;
  // Hors zone de projection : aucune distance chiffrée inventée, aucune décision de guidage.
  if(!best||distant<d)return suspend('hors domaine local');
  if(d-fix.accuracy>=L.off){
   anchor=null;if(!off)off={count:0,since:fix.timestamp};off.count++;
   const confirmed=off.count>=L.offCount&&fix.timestamp-off.since>=L.offTime;
   return current=state(confirmed?'écart persistant simulé':'écart à confirmer',{distance:d,offCount:off.count});
  }
  off=null;
  if(d+fix.accuracy>L.on){anchor=null;return current=state('zone incertaine',{distance:d});}
  const close=candidates.filter(c=>c.distance<=d+Math.max(8,2*fix.accuracy));
  const separated=(a,b)=>a.part!==b.part||Math.abs(a.along-b.along)>L.ambiguityAlong;
  let choice=best,possible=close;
  if(anchor){
   const dt=(fix.timestamp-anchor.time)/1000;
   if(dt>0&&dt<=L.maxGap/1000){
    const reach=L.maxSpeed*dt+fix.accuracy+anchor.accuracy+5;
    possible=close.filter(c=>c.part===anchor.part&&Math.abs(c.along-anchor.along)<=reach);
    if(!possible.length||!possible.includes(best)&&best.distance+fix.accuracy<possible[0].distance)return suspend('progression incohérente');
    choice=possible[0];
   }else anchor=null;
  }
  if(possible.some(c=>separated(c,choice))||choice.distance+fix.accuracy>L.on){anchor=null;return current=state('branches ambiguës',{distance:d,candidates:possible.length});}
  anchor={...choice,time:fix.timestamp,accuracy:fix.accuracy};
  return current=state('proche du tracé',{distance:choice.distance,progress:choice.along,remaining:Math.max(0,route.total-choice.along),part:choice.part+1,candidates:possible.length});
 }
 return {push,tick,reset,state:()=>({...current}),total:route.total};
}
// Géométrie fictive en mètres autour d'un point arbitraire, aucun parcours à suivre.
export const point=(east,north)=>({latitude:north/(R*rad),longitude:east/(R*rad)});
export const fixAt=(east,north,seconds,accuracy=3)=>({...point(east,north),timestamp:100000+1000*seconds,accuracy});
export const fixtures={straight:[[point(0,0),point(0,200),point(0,400)]],parallel:[[point(0,0),point(0,200),point(18,200),point(18,0)]],cross:[[point(-100,0),point(100,0),point(100,100),point(0,100),point(0,-100)]],broken:[[point(0,0),point(0,100)],[point(0,200),point(0,300)]]};
