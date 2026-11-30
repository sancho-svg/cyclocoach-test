import {meters} from './route.mjs';
const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
export function destination(p,km,bearing){const r=Math.PI/180,d=km/6371,a=p.lat*r,b=p.lon*r,t=bearing*r;const lat=Math.asin(Math.sin(a)*Math.cos(d)+Math.cos(a)*Math.sin(d)*Math.cos(t));return {lat:lat/r,lon:((b+Math.atan2(Math.sin(t)*Math.sin(d)*Math.cos(a),Math.cos(d)-Math.sin(a)*Math.sin(lat)))/r+540)%360-180};}
export function loopSeeds(origin,km){if(!valid(origin)||!Number.isFinite(km)||km<5||km>300)throw Error('Départ ou distance invalide');return [0,60,120,180,240,300].map(b=>[origin,destination(origin,km/4,b-30),destination(origin,km/4,b+30),origin]);}
// Provider contract: one segment per consecutive geometry pair, with explicit surface/access evidence.
export function auditLoop(route,origin,target){const reasons=[];const p=route?.points,s=route?.segments;if(!valid(origin)||!Array.isArray(p)||p.length<3||!p.every(valid)||!Array.isArray(s)||s.length!==p.length-1)return {accepted:false,reasons:['Géométrie ou couverture des segments incomplète']};let distance=0,gain=0;for(let i=0;i<s.length;i++){const a=p[i],b=p[i+1],seg=s[i];distance+=meters(a,b);if(!seg||seg.surface!=='asphalt'||seg.bicycleAllowed!==true||seg.verified!==true)reasons.push('Revêtement ou accès non confirmé : segment '+(i+1));if(!Number.isFinite(a.ele)||!Number.isFinite(b.ele))reasons.push('Altitude manquante');else gain+=Math.max(0,b.ele-a.ele);}if(meters(origin,p[0])>30||meters(origin,p.at(-1))>30)reasons.push('Boucle non fermée au départ');const km=distance/1000;if(!target||!Number.isFinite(target.minKm)||!Number.isFinite(target.maxKm)||km<target.minKm||km>target.maxKm)reasons.push('Distance hors cible');if(!target||!Number.isFinite(target.minGain)||!Number.isFinite(target.maxGain)||gain<target.minGain||gain>target.maxGain)reasons.push('Dénivelé hors cible');return {accepted:!reasons.length,reasons:[...new Set(reasons)],km,gain};}
export async function planLoops(origin,target,provider){if(typeof provider!=='function')throw Error('Service de routage non configuré');const seeds=loopSeeds(origin,(target.minKm+target.maxKm)/2),accepted=[],rejected=[];for(const waypoints of seeds){try{const route=await provider(waypoints);const audit=auditLoop(route,origin,target);(audit.accepted?accepted:rejected).push({route,audit});}catch(e){rejected.push({audit:{accepted:false,reasons:['Service de routage indisponible']}});}}return {accepted,rejected};}
// Bounded retries; every alternative passes the same strict audit.
export async function planStrictLoops(origin,target,provider,{maxAttempts=12}={}){
 if(typeof provider!=='function')throw Error('Service de routage non configuré');
 if(!Number.isInteger(maxAttempts)||maxAttempts<1||maxAttempts>18)throw Error('Limite de recherche invalide');
 const mid=(target.minKm+target.maxKm)/2, accepted=[],rejected=[];
 const seeds=[1,.85,1.15].flatMap(f=>loopSeeds(origin,Math.max(5,Math.min(300,mid*f))));
 for(const waypoints of seeds.slice(0,maxAttempts)){
  try{const route=await provider(waypoints);const audit=auditLoop(route,origin,target);(audit.accepted?accepted:rejected).push({route,audit});if(accepted.length>=3)break;}
  catch{rejected.push({audit:{accepted:false,reasons:['Service de routage indisponible']}});}
 }
 return {accepted,rejected,attempts:accepted.length+rejected.length};
}
