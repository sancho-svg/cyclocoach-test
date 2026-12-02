import {BANDS,band} from './h6g3g6c42-relief.mjs';
export const RULES=Object.freeze({minCellSec:60,minMatchedSec:600,minRides:3,minLead:0.02,maxRows:200000});
const provisional={1:[93,96],2:[93,96],3:[89,91],4:[89,91],5:[89,91],6:[89,91],7:[89,91]};
const finite=(x,l,h)=>Number.isFinite(x)&&x>=l&&x<=h;
// One row = a non-overlapping moving-time aggregate from a FIT analysis; no FIT decoding here.
// A row must have a narrow grade/HR/cadence stratum, not a whole-ride mean.
export function cadenceEvidence(rows=[]){
 if(!Array.isArray(rows)||rows.length>RULES.maxRows)throw Error('Historique agrégé invalide ou trop volumineux.');
 const cells=new Map();let rejected=0,accepted=0;const ids=new Set();
 for(const r of rows){if(!r||typeof r.rideId!=='string'||!r.rideId.trim()||typeof r.sampleId!=='string'||!r.sampleId.trim()||!Number.isInteger(r.grade)||!finite(r.grade,0,25)||!Number.isInteger(r.hrBand)||r.hrBand%5!==0||!finite(r.hrBand,80,170)||!Number.isInteger(r.cadenceBand)||r.cadenceBand%5!==0||!finite(r.cadenceBand,55,115)||!finite(r.seconds,1,3600)||!finite(r.distanceM,0.1,100000)||!finite(r.gainM,0,20000)||!finite(r.distanceM/r.seconds*3.6,1,65)||Math.abs(100*r.gainM/r.distanceM-r.grade)>0.75){rejected++;continue;}
 const id=JSON.stringify([r.rideId,r.sampleId]);if(ids.has(id)){rejected++;continue;}ids.add(id);const b=band(r.grade);if(b<1||b>7){rejected++;continue;}
 const key=JSON.stringify([b,r.rideId,r.grade,r.hrBand]);let m=cells.get(key);if(!m){m={b,ride:r.rideId,groups:new Map()};cells.set(key,m);}accepted++;let c=m.groups.get(r.cadenceBand);if(!c){c={s:0,d:0,g:0};m.groups.set(r.cadenceBand,c);}c.s+=r.seconds;c.d+=r.distanceM;c.g+=r.gainM;
 }
 const results=[];
 for(let b=1;b<=7;b++){const relevant=[...cells.values()].filter(c=>c.b===b);const candidates=[...new Set(relevant.flatMap(c=>[...c.groups].filter(([,v])=>v.s>=RULES.minCellSec).map(([k])=>k)))].sort((a,b)=>a-b);
 // Require common matched cells for ALL compared bands; do not cherry-pick unmatched evidence.
 const matched=relevant.filter(c=>candidates.length>=2&&candidates.every(k=>(c.groups.get(k)?.s||0)>=RULES.minCellSec));const rides=new Set(matched.map(c=>c.ride));let sec=0;const sums=candidates.map(k=>({cadence:[k,k+4],speed:0,vam:0}));
 for(const c of matched){const w=Math.min(...candidates.map(k=>c.groups.get(k).s));sec+=w;for(let i=0;i<candidates.length;i++){const v=c.groups.get(candidates[i]);sums[i].speed+=w*v.d/v.s*3.6;sums[i].vam+=w*v.g/v.s*3600;}}
 for(const v of sums){v.speed=sec?v.speed/sec:null;v.vam=sec&&b>1?v.vam/sec:null;}
 const eligible=rides.size>=RULES.minRides&&sec>=RULES.minMatchedSec&&candidates.length>=2;
 function winner(metric){if(!eligible)return null;const rank=[...sums].sort((x,y)=>y[metric]-x[metric]);return rank[0][metric]>0&&rank[0][metric]>=rank[1][metric]*(1+RULES.minLead)?rank[0]:null;}
 const speed=winner('speed'),vam=b>1?winner('vam'):null;const agree=!!speed&&(b===1||!!vam&&vam.cadence[0]===speed.cadence[0]);
 results.push({band:b,label:BANDS[b],target:agree?speed.cadence:[...provisional[b]],source:agree?'historique comparé':'provisoire',status:agree?'avantage observé':!eligible?'données insuffisantes':speed&&vam?'critères divergents':'écart non concluant',speedWinner:speed?.cadence||null,vamWinner:vam?.cadence||null,rides:rides.size,matchedSeconds:sec,compared:sums});
 }
 return {bands:results,acceptedRows:accepted,rejectedRows:rejected};
}
export function prepareStrategy(relief,{rows=[],fatigue=null,pain=false,rideHistory=[]}={}){
 if(!relief||!Array.isArray(relief.windows)||!Array.isArray(relief.bins))throw Error('Analyse du relief requise.');
 if(fatigue!==null&&(!Number.isInteger(fatigue)||fatigue<1||fatigue>10))throw Error('Fatigue : entier de 1 à 10.');
 if(typeof pain!=='boolean')throw Error('Indication de douleur invalide.');
 const e=cadenceEvidence(rows),hold=pain||fatigue>=8,review=fatigue===null||fatigue>=6;
 const mode=hold?'report conseillé':review?'endurance prudente à confirmer':'endurance progressive';
 const segments=[];for(const w of relief.windows){const b=band(w.grade),t=hold||b===0||b===8?null:e.bands[b-1].target;const note=b===8?'Relief inconnu : pas de cible.':b===0?'Descente : récupération si conditions sûres.':b>=5?'Anticiper un braquet plus facile ; réduire l’effort si nécessaire.':'Pédalage souple, effort soutenable.';const last=segments.at(-1);if(last&&last.band===b&&last.runId===w.runId&&w.runId!==null&&Math.abs(last.endM-w.startM)<1e-5){last.endM=w.endM;}else segments.push({startM:w.startM,endM:w.endM,runId:w.runId,band:b,label:BANDS[b],target:t,source:t?e.bands[b-1].source:null,note});}
 // Only give historical comparisons against usable whole-ride reference metrics, never infer route completion.
 const refs=Array.isArray(rideHistory)?rideHistory.filter(r=>r&&finite(r.distanceKm,1,1000)&&finite(r.gainM,0,30000)):[];
 const maxDistance=refs.length?Math.max(...refs.map(r=>r.distanceKm)):null,maxGain=refs.length?Math.max(...refs.map(r=>r.gainM)):null;
 const comparison={referenceCount:refs.length,maxDistanceKm:maxDistance,maxGainM:maxGain,distanceBeyondHistory:relief.routeOnly||maxDistance===null?null:relief.distanceM/1000>maxDistance,gainBeyondHistory:relief.partial||relief.routeOnly||relief.gainM===null||maxGain===null?null:relief.gainM>maxGain};
 return {mode,hold,review,routeOnly:relief.routeOnly,partial:relief.partial,evidence:e,segments,comparison,durationMinutes:null,durationReason:'Pas de modèle de durée validé sur le parcours entier (descentes, arrêts, vent, terrain).',hydration:{intervalActiveMinutes:10,excludePauses:true,resetOnReroute:false},voiceHR:false,navigationValidee:false,canStartNavigation:false};
}
