import {inspectLocalFit,MAX_BYTES} from '../banc-r5-fit/fit-preview.mjs';
import {POLICY} from '../banc-r7-cadences/repeatability.mjs';
import {inspectFineCadences} from '../banc-r7b-cadences-fines/cohorts.mjs';
import {describeFine} from '../banc-r7b-cadences-fines/repeatability.mjs';
// Pilot sensitivity analysis; not a statistical significance test, nor an optimal cadence estimator.
export const SENSITIVITY=Object.freeze({minDays:4,speedMargin:0.2,vamMargin:20});
const key=x=>JSON.stringify([x.mode,x.slope,x.lower,x.higher,x.gradeFrom,x.heartFrom]);
const day=r=>new Date(r.preview.startMs).toISOString().slice(0,10);
const check=(x,m)=>{if(!x)throw Error(m)};
const round=x=>Math.round(x*100)/100;
function metric(full,removed,margin){
 if(full===null)return null;
 if(!removed.length||removed.some(x=>x===null||!Number.isFinite(x.median)))return {status:'insufficient',median:full.median,leaveOneDayRange:null};
 const values=[full.median,...removed.map(x=>x.median)],lo=Math.min(...values),hi=Math.max(...values);
 const positive=lo>margin,negative=hi< -margin,small=lo>=-margin&&hi<=margin;
 const status=positive?'positive-descriptive':negative?'negative-descriptive':small?'within-pilot-margin':'unstable-or-small';
 return {status,median:full.median,leaveOneDayRange:[round(Math.min(...values.slice(1))),round(Math.max(...values.slice(1)))],dailySigns:{positive:full.positive,negative:full.negative,equal:full.equal}};
}
export function describeSensitivity(reports,{active=()=>true}={}){
 check(active(),'Interruption');const base=describeFine(reports),byDate=new Map();
 for(const r of reports){const d=day(r);if(!byDate.has(d))byDate.set(d,[]);byDate.get(d).push(r);}
 const perDate=new Map(),without=new Map();
 for(const [d,rs] of byDate){check(active(),'Interruption');perDate.set(d,new Set(describeFine(rs).candidates.map(key)));}
 for(const d of byDate.keys()){check(active(),'Interruption');without.set(d,new Map(describeFine(reports.filter(r=>day(r)!==d)).candidates.map(x=>[key(x),x])));}
 const candidates=base.candidates.map(c=>{
  const k=key(c),dates=[...perDate].filter(([d,keys])=>keys.has(k)).map(([d])=>d);
  check(dates.length===c.distinctUtcDays,'Nombre de dates divergent');
  const variants=dates.map(d=>without.get(d).get(k));
  const sufficient=dates.length>=SENSITIVITY.minDays&&variants.every(v=>v?.sufficientForDescriptiveDisplay);
  return {...c,sensitivityEligible:sufficient,speedSensitivity:sufficient?metric(c.speedDeltaKmh,variants.map(v=>v.speedDeltaKmh),SENSITIVITY.speedMargin):null,vamSensitivity:sufficient?metric(c.vamDelta,variants.map(v=>v.vamDelta),SENSITIVITY.vamMargin):null};
 });
 check(active(),'Interruption');
 return {...base,schema:'R7C-sensitivity-v1',candidates,sensitivityPolicy:{...SENSITIVITY},optimalCadence:null,gridChangeAuthorized:false,learningEligible:false,persisted:false,limits:base.limits+' Retrait de chaque date contributrice ; seuils descriptifs provisoires, ni intervalle de confiance ni preuve causale. Aucun choix automatique.'};
}
export async function inspectSensitivity(files,{active=()=>true}={}){
 check(Array.isArray(files)&&files.length>=1&&files.length<=POLICY.maxFiles&&files.every(b=>b instanceof Uint8Array&&b.length>=14&&b.length<=MAX_BYTES)&&files.reduce((s,b)=>s+b.length,0)<=POLICY.maxBatchBytes,'Lot FIT hors périmètre');
 const reports=[];for(const raw of files.map(b=>b.slice())){check(active(),'Interruption');const preview=await inspectLocalFit(raw,{active}),cadences=await inspectFineCadences(raw,{active});reports.push({preview,cadences});}
 return describeSensitivity(reports,{active});
}
