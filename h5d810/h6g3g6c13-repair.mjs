import {distance,target} from './h6g3g1-routes.mjs';
import {requestUrl,parseRoute} from './h6g3g6c11-routes.mjs';
import {activePoint} from './h6g3e2-location.mjs';
import {cleanVias,contextMatches} from './h6g3g6c13-search.mjs';
import {classify} from './h6g3g6c-search.mjs';
import {analyzeConnector,intervalPath} from './h6g3g6b-connect.mjs';
export const VERSION='H6-G3G6.C1.2';
export const RADII=Object.freeze([20,35,50]);
// Only repair a sport-conforming rejected candidate with a substantial non-exempt interval.
export function repairSeed(entries,model,t,start){return entries.map(e=>({...e,result:classify(e.route,model,t,start)})).filter(e=>e.result.cibles==='conforme'&&e.result.geometrie?.statut==='rejet_geometrie'&&e.result.geometrie.metresNonExemptes>=50).sort((a,b)=>a.result.geometrie.metresNonExemptes-b.result.geometrie.metresNonExemptes||Math.abs(a.result.dureeMinutes-t.minutes)-Math.abs(b.result.dureeMinutes-t.minutes))[0]??null;}
export function planRepair(session,p,t,model,start,now=Date.now()){
 activePoint(p,now);t=target(t);if(!contextMatches(session,p,t)||session.rounds.length!==3||session.repair||session.repairStarted)throw Error('Correction disponible après trois lots, une seule fois, avec le même départ et les mêmes cibles.');
 const seed=repairSeed(session.entries,model,t,start);if(!seed)throw Error('Aucun candidat sportif conforme avec répétition substantielle à corriger.');
 const route=seed.route,a=analyzeConnector(route),origin={lat:session.origin.lat,lon:session.origin.lon};
 const intervals=a.intervallesClasses.filter(x=>x.type==='repetition_non_exemptee'&&(x.kmFin-x.kmDebut)*1000>=50).sort((x,y)=>(y.kmFin-y.kmDebut)-(x.kmFin-x.kmDebut));
 const stem=a.raccord.longueurCommuneVerifieeMetres??0, out=[];
 for(const x of intervals){const len=(x.kmFin-x.kmDebut)*1000,mid=(x.kmDebut+x.kmFin)/2;const center=intervalPath(route,mid,Math.min(x.kmFin,mid+.001))[0];if(distance(origin,center)<=stem+170)continue;
  for(const [i,radius] of RADII.entries()){const vias=cleanVias(route,i===1?4:3);if(!vias||vias.some(v=>distance(v,center)<=radius+100||distance(origin,v)<100)||vias.some((v,j)=>vias.slice(0,j).some(w=>distance(v,w)<150)))continue;
   out.push({label:`Correction ciblée · essai ${out.length+1}`,points:[origin,...vias,origin],strategy:'contournement_cible',seed:route.label,nogo:{lat:center.lat,lon:center.lon,radius},zone:{kmDebut:x.kmDebut,kmFin:x.kmFin,longueurMetres:len}});
  }if(out.length)break;
 }
 if(!out.length)throw Error('Aucune zone de correction suffisamment éloignée du départ et des points imposés. Aucun routage lancé.');return {seed,cands:out};
}
export function repairUrl(c){const u=new URL(requestUrl(c)),n=c.nogo;if(!n||!RADII.includes(n.radius)||!Number.isFinite(n.lat)||!Number.isFinite(n.lon)||Math.abs(n.lat)>90||Math.abs(n.lon)>180||c.points.some(p=>distance(p,n)<=n.radius+100))throw Error('Zone de contournement invalide.');u.searchParams.set('nogos',`${n.lon.toFixed(6)},${n.lat.toFixed(6)},${n.radius}`);return u.toString();}
export async function repairBatch(session,p,t,model,start,{fetcher=fetch,signal,progress=()=>{},checkpoint=()=>{},pause=()=>new Promise(r=>setTimeout(r,1500)),now=()=>Date.now()}={}){
 const {seed,cands}=planRepair(session,p,t,model,start,now());session.repairStarted=true;const entries=[],errors=[];let requests=0;const snap=()=>checkpoint({repair:true,batch:'correction',seed:seed.result,cands,entries,routes:entries.map(e=>e.route),errors,requests});snap();
 for(const c of cands){snap();let stop=false;try{if(signal?.aborted)throw Object.assign(Error(),{name:'AbortError'});activePoint(p,now());progress(requests+1,c.label);requests++;try{snap();}catch(e){throw Object.assign(e,{checkpointFailure:true});}const res=await fetcher(repairUrl(c),{signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error'});if(!res.ok)throw Error('Service de routage : HTTP '+res.status);const route=parseRoute(await res.json(),c,t);entries.push({route,candidate:c});}catch(e){if(e.checkpointFailure)throw e;errors.push({label:c.label,message:e.name==='AbortError'?'Délai réseau dépassé':/^Service de routage : HTTP \d+$/.test(e.message)?e.message:'Routage indisponible ou invalide'});if(e.name==='AbortError'||e instanceof TypeError||/HTTP (429|5\d\d)/.test(e.message)||!requests)stop=true;}snap();if(stop)break;if(c!==cands.at(-1))await pause();}
 const result={repair:true,batch:'correction',seed:seed.result,cands,entries,routes:entries.map(e=>e.route),errors,requests};session.repair=result;return result;
}
export function repairReport(result,model,t,start,session){const parcours=result.entries.map(e=>({...classify(e.route,model,t,start),strategie:e.candidate.strategy,sourceAdaptation:e.candidate.seed,pointsIntermediaires:e.candidate.points.length-2,rayonContournementMetres:e.candidate.nogo.radius,zone:e.candidate.zone}));return {version:VERSION,lot:'correction',requetes:result.requests,essaisPrevus:result.cands.length,recus:result.routes.length,erreurs:result.errors,sourceCorrection:result.seed,parcours,cumul:{lots:session.rounds.length,requetes:session.rounds.reduce((n,r)=>n+r.requests,0)+result.requests,recus:session.entries.length+result.entries.length,admissibles:[...session.entries,...result.entries].filter(e=>classify(e.route,model,t,start).admissible).length},coordonneesMasquees:true,ecrituresFIT:0,ecrituresSuivi:0,ecrituresStockage:0};}
export function diagnosticEntries(session,model,t,start){return [...(session?.entries??[]),...(session?.repair?.entries??[])].map(e=>({...e,result:classify(e.route,model,t,start)})).filter(e=>!e.result.admissible&&e.result.geometrie);}
