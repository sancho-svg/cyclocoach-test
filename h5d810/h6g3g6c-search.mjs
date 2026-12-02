import {offset,target,fetchRoute} from './h6g3g1-routes.mjs';
import {activePoint} from './h6g3e2-location.mjs';
import {analyzeConnector} from './h6g3g6b-connect.mjs';
import {profile} from './h6g3g2-profile.mjs';
import {assessTargets} from './h6g3g52-optimize.mjs';
export const VERSION='H6-G3G6.C1', MAX_REQUESTS=3, BORDER_METRES=5;
export function newCandidates(p,t,batch=1,now=Date.now()){
 activePoint(p,now);t=target(t);if(![1,2,3].includes(batch)||Math.abs(p.lat)>80)throw Error('Lot ou latitude hors périmètre pilote.');
 const layouts=[[20,50,1],[60,60,.93],[100,70,1.05]], [rotation,half,factor]=layouts[batch-1];
 const r=(t.minKm+t.maxKm)*500/(1.25*(2+2*Math.sin(half*Math.PI/180)))*factor;
 return [0,120,240].map((h,i)=>({label:`Lot ${batch} · essai ${i+1}`,points:[{lat:p.lat,lon:p.lon},offset(p,(h+rotation-half+360)%360,r),offset(p,(h+rotation+half)%360,r),{lat:p.lat,lon:p.lon}]}));
}
export function geometryGate(route){
 const a=analyzeConnector(route),c=a.raccord,non=a.intervallesClasses.filter(x=>x.type==='repetition_non_exemptee');
 // Only one tiny residual directly adjoining the verified terminal stem can be classified as boundary uncertainty. Never suppress the raw metric.
 const cut=a.distanceGeometriqueMetres-c.longueurCommuneVerifieeMetres;
 const boundary=non.length===1&&c.statut==='raccord_potentiel'&&non[0].sens==='sens_inverse'&&Math.abs(non[0].kmFin*1000-cut)<1e-5&&a.metresRepetesNonExemptes<=BORDER_METRES+1e-6&&a.intervallesClasses.some(x=>x.type==='raccord_potentiel'&&Math.abs(x.kmDebut*1000-cut)<1e-5&&Math.abs(x.kmFin*1000-a.distanceGeometriqueMetres)<1e-5);
 const valid=['aucun_raccord_identifie','raccord_potentiel'].includes(c.statut)&&c.fermetureMetres<=8&&(non.length===0||boundary);
 return {statut:valid?(boundary?'frontiere_a_verifier':'sans_repetition_detectee'):'rejet_geometrie',admissible:valid&&!boundary,frontiereMetres:boundary?a.metresRepetesNonExemptes:0,metresNonExemptes:a.metresRepetesNonExemptes,raccordMetres:a.metresRaccordPotentiel,raccordStatut:c.statut,necessiteProuvee:false,fermetureMetres:c.fermetureMetres};
}
export function classify(route,model,t,start){try{t=target(t);const g=geometryGate(route),p=profile(route,model,t,start),checks={distance:Number.isFinite(route.km)&&route.km>=t.minKm&&route.km<=t.maxKm,denivele:Number.isFinite(route.climb)&&route.climb>=t.minD&&route.climb<=t.maxD},a=assessTargets({...route,checks},p,t);return {label:route.label,km:route.km,denivele:route.climb,dureeMinutes:p.seconds/60,geometrie:g,cibles:a.statut,statut:!g.admissible?g.statut:a.statut==='conforme'?'candidat': 'rejet_cibles',admissible:g.admissible&&a.statut==='conforme'};}catch{return {label:route.label,statut:'indisponible',admissible:false};}}
export async function searchBatch(p,t,batch,{fetcher,signal,progress=()=>{},pause=()=>new Promise(r=>setTimeout(r,1500)),now=()=>Date.now()}={}){
 const cands=newCandidates(p,t,batch,now()),routes=[],errors=[];let requests=0;
 for(const c of cands){try{if(signal?.aborted)throw Object.assign(Error(),{name:'AbortError'});activePoint(p,now());progress(requests+1,c.label);requests++;routes.push(await fetchRoute(c,t,{fetcher,signal}));}catch(e){const fatal=e.name==='AbortError'||e instanceof TypeError||/HTTP (429|5\d\d)/.test(e.message);errors.push({label:c.label,message:e.name==='AbortError'?'Délai réseau dépassé':/^Service de routage : HTTP \d+$/.test(e.message)?e.message:'Routage indisponible ou invalide'});if(fatal||requests===0)break;}if(c!==cands.at(-1))await pause();}
 return {cands,routes,errors,requests,batch};
}
export function searchReport(result,model,t,start){return {version:VERSION,lot:result.batch,requetes:result.requests,essaisPrevus:MAX_REQUESTS,recus:result.routes.length,erreurs:result.errors,parcours:result.routes.map(r=>classify(r,model,t,start)),coordonneesMasquees:true,ecrituresFIT:0,ecrituresSuivi:0,ecrituresStockage:0};}
