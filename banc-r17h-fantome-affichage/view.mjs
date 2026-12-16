// R17H — view model of the ghost on a schematic track. Simulation only.
import {createConservativeMatcher} from '../banc-r17c-fantome-ambiguite/match.mjs';
const ck=(x,m)=>{if(!x)throw Error(m)},finite=Number.isFinite;
const position=p=>p&&finite(p.lat)&&finite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
export function createGhostView({mode,trace,cadence}={}){
 ck(mode==='simulation'&&Array.isArray(cadence)&&cadence.length===2&&cadence.every(n=>Number.isInteger(n)&&n>=50&&n<=130)&&cadence[0]<=cadence[1],'invalid-view');
 const matcher=createConservativeMatcher({mode,trace}),points=structuredClone(trace.points);
 const project=p=>({x:((p.lon-points[0].lon+540)%360-180)*Math.cos(points[0].lat*Math.PI/180),y:p.lat-points[0].lat});
 const raw=points.map(project);
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(const p of raw){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y)}
 const scale=Math.min(300/Math.max(maxX-minX,1e-8),220/Math.max(maxY-minY,1e-8));
 const xy=p=>{const q=project(p);return {x:170+(q.x-(minX+maxX)/2)*scale,y:130-(q.y-(minY+maxY)/2)*scale}};
 const route=points.map(xy);
 function view(r,fix){
  const tracking=['matched-fixture','difference-uncertain','time-uncertain','start-qualified'].includes(r.status);
  const known=r.status==='matched-fixture'&&finite(r.deltaS)&&Array.isArray(r.deltaRangeS)&&r.deltaRangeS.length===2&&(r.deltaRangeS[0]>0||r.deltaRangeS[1]<0);
  // Conservative whole-second magnitude: never display a stronger lead/deficit than the bound.
  const seconds=known?Math.floor(Math.min(...r.deltaRangeS.map(Math.abs))):0;
  const delta=known&&seconds>0?{direction:r.deltaS>0?'ahead':'behind',seconds}:null;
  return {schema:'R17H-ghost-view-v1',status:r.status,route,cyclist:tracking&&position(fix)?xy(fix):null,ghost:tracking&&position(r.ghostPosition)?xy(r.ghostPosition):null,delta,cadenceLabel:cadence.join('–')+' tr/min',comparisonLabel:delta?(delta.direction==='ahead'?'Avance estimée : au moins ':'Retard estimé : au moins ')+seconds+' s':r.status==='start-qualified'?'Départ simulé':tracking?'Écart non établi':'Comparaison suspendue',simulation:true,activePrescription:false,realMap:false,voiceAuthorized:false};
 }
 return Object.freeze({start:(fix)=>view(matcher.start(fix,{explicit:true}),fix),observe:fix=>view(matcher.observe(fix),fix),interrupt:()=>view(matcher.interrupt(),null)});
}
export function publicSummary(v){return {schema:v.schema,simulation:true,positionVisible:!!v.cyclist,ghostVisible:!!v.ghost,deltaVisible:!!v.delta,cadenceVisible:!!v.cadenceLabel,activePrescription:false,realMap:false,privateValuesExported:false}}
