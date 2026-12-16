// R12Y: categorical rejection causes, no personal position data.
import {COURSE_LIMITS as L} from '../banc-r12w-cap/course.mjs';
export const REASONS=Object.freeze(['no-position','invalid-time','stale','future','out-of-order','invalid-position','accuracy','speed-missing','speed-low','speed-high','heading-missing','heading-invalid']);
export function rejectReason(p,now,last=null){
 if(!p?.coords)return 'no-position';
 const c=p.coords,t=p.timestamp;
 if(!Number.isFinite(t)||!Number.isFinite(now))return 'invalid-time';
 if(now-t>=L.maxAgeMs)return 'stale';
 if(now-t < -L.futureToleranceMs)return 'future';
 if(last!==null&&t<=last)return 'out-of-order';
 if(!Number.isFinite(c.latitude)||Math.abs(c.latitude)>90||!Number.isFinite(c.longitude)||Math.abs(c.longitude)>180)return 'invalid-position';
 if(!Number.isFinite(c.accuracy)||c.accuracy<=0||c.accuracy>L.maxAccuracyM)return 'accuracy';
 if(!Number.isFinite(c.speed))return 'speed-missing';
 if(c.speed<L.minSpeedMps)return 'speed-low';
 if(c.speed>L.maxSpeedMps)return 'speed-high';
 if(c.heading===null||c.heading===undefined)return 'heading-missing';
 if(!Number.isFinite(c.heading)||c.heading<0||c.heading>=360)return 'heading-invalid';
 return null;
}
export function makeReasons(){return Object.fromEntries([...REASONS,'other'].map(x=>[x,0]))}
export const LABELS=Object.freeze({'no-position':'Pas de position GPS','invalid-time':'Date GPS non valide',stale:'Position trop ancienne',future:'Date GPS incohérente','out-of-order':'Mesure répétée ou ancienne','invalid-position':'Position invalide',accuracy:'Précision insuffisante','speed-missing':'Vitesse indisponible','speed-low':'Vitesse trop faible pour déterminer le cap','speed-high':'Vitesse incohérente','heading-missing':'Cap non fourni par le GPS','heading-invalid':'Cap GPS invalide',other:'Mesure non exploitable'});
