import {prepare as previous} from './h6g3g6c18-adaptation.mjs';
import {labels} from './h6g3g2-profile.mjs';
export const VERSION='H6-G3G6.C1.9';
const finite=Number.isFinite,eps=1e-7;
export function modelFrom(report,view){
 const a=report.adaptation,ph=a?.phases;
 if(!report.selection?.admissible||a?.etat!=='provisoire_adaptee'||!view||!Array.isArray(ph)||ph.length!==3)return null;
 const km=view.km,segments=view.p.segments;
 if(!finite(km)||km<=0||!segments.length||ph.some((x,i)=>x.nom!==['Échauffement','Travail principal','Retour au calme'][i]||!finite(x.minutes)||x.minutes<=0||!finite(x.kmDebut)||!finite(x.kmFin)||x.kmFin<=x.kmDebut||!Array.isArray(x.fc)||x.fc.length!==2||!x.fc.every(finite)||x.fc[0]>x.fc[1])||Math.abs(ph[0].kmDebut)>eps||Math.abs(ph[2].kmFin-km)>eps||ph.slice(1).some((x,i)=>Math.abs(x.kmDebut-ph[i].kmFin)>eps))return null;
 if(segments.some((s,i)=>!finite(s.kmStart)||!finite(s.kmEnd)||s.kmEnd<=s.kmStart||!Number.isInteger(s.band)||s.band<0||s.band>8||Math.abs(s.kmStart-(i?segments[i-1].kmEnd:0))>eps)||Math.abs(segments.at(-1).kmEnd-km)>eps)return null;
 return {km,phases:ph.map(x=>({...x,fc:[...x.fc]})),segments:segments.map(s=>({kmStart:s.kmStart,kmEnd:s.kmEnd,band:s.band})),cadences:Object.fromEntries((report.strategie?.cadence??[]).map(c=>[c.pente,c.cible])),climbs:(report.montees??[]).filter(c=>finite(c.kmDebut)&&finite(c.kmSommet)&&c.kmSommet>c.kmDebut&&c.kmDebut>=0&&c.kmSommet<=km+eps).map(c=>({numero:c.numero,kmDebut:c.kmDebut,kmSommet:c.kmSommet,penteMoyenne:c.penteMoyenne})),duree:a.dureeParcours};
}
export const initial=()=>({km:0,minutes:0,pauseMinutes:0,etat:'roule',retourVerrouille:false});
// Horloge de roulage indépendante du kilométrage. Aucun rattrapage du travail principal.
export function advance(m,s,event){
 if(!m||!s||!event||s.etat==='arrivee')throw Error('Simulation indisponible ou terminée. Réinitialiser.');
 const {km,minutes,pauseMinutes}=event;
 if(![km,minutes,pauseMinutes].every(finite)||km<s.km||km>m.km+eps||minutes<s.minutes||pauseMinutes<s.pauseMinutes)throw Error('Valeurs invalides ou recul : réinitialiser la simulation.');
 const paused=event.pause===true;
 if(paused&&(km!==s.km||minutes!==s.minutes))throw Error('En pause, distance et temps roulé restent fixes.');
 if(!paused&&(km>s.km)!==(minutes>s.minutes))throw Error('Un déplacement simulé exige distance et temps roulé croissants.');
 if(!paused&&pauseMinutes!==s.pauseMinutes)throw Error('Le temps de pause ne progresse que pendant un arrêt.');
 const k=Math.min(km,m.km),arrived=k>=m.km-eps;
 const endWork=m.phases[0].minutes+m.phases[1].minutes;
 return {km:k,minutes,pauseMinutes,etat:arrived?'arrivee':paused?'pause':'roule',retourVerrouille:s.retourVerrouille||minutes>=endWork||k>=m.phases[2].kmDebut};
}
export function instruction(m,s){
 const base={km:s.km,minutesRoulees:s.minutes,minutesPause:s.pauseMinutes,etat:s.etat,simulation:true,validationNavigation:false,validationPrescription:false};
 if(s.etat==='arrivee')return {...base,phase:'Arrivée',fc:null,cadence:null,pente:null,qualitePente:null,prochaineMontee:null,minutesTravailRestantes:0,consigne:'Fin de simulation. Aucun rattrapage.'};
 const [warm,work,cool]=m.phases,workEnd=warm.minutes+work.minutes;
 const i=s.retourVerrouille||s.minutes>=workEnd||s.km>=cool.kmDebut?2:s.minutes<warm.minutes?0:1;
 const ph=m.phases[i],seg=m.segments.find(x=>s.km>=x.kmStart-eps&&s.km<x.kmEnd-eps)??m.segments.at(-1),band=seg.band,pente=labels[band];
 const next=m.climbs.find(c=>c.kmSommet>s.km+eps),enMontee=next&&s.km>=next.kmDebut;
 return {...base,phase:ph.nom,fc:[...ph.fc],cadence:s.etat==='pause'||band===0||band===8?null:m.cadences[pente]??null,pente,qualitePente:band===8?'inconnue':'estimee',prochaineMontee:next?{numero:next.numero,etat:enMontee?'en_cours':'a_venir',distanceMetres:Math.max(0,(next.kmDebut-s.km)*1000),distanceSommetMetres:(next.kmSommet-s.km)*1000,penteMoyenne:next.penteMoyenne}:null,minutesTravailRestantes:i===2?0:Math.min(work.minutes,Math.max(0,workEnd-s.minutes)),consigne:s.etat==='pause'?'Pause : aucune cadence imposée ; horloge roulée figée.':band===8?'Pente inconnue : aucune cadence imposée.':band===0?'Descente : aucune cadence imposée. Priorité à la sécurité.':'Cibles indicatives ; respecter la phase et la sécurité.'};
}
export function scenarios(m){
 const first=instruction(m,initial()),warm=m.phases[0],work=m.phases[1],cool=m.phases[2],end=warm.minutes+work.minutes;
 const at=(km,minutes)=>advance(m,initial(),{km,minutes,pauseMinutes:0});
 const slow=instruction(m,at(cool.kmDebut/2,end+1));
 const fast=instruction(m,at(cool.kmDebut,warm.minutes+1));
 const stop=advance(m,initial(),{km:0,minutes:0,pauseMinutes:5,pause:true});
 const last=instruction(m,at(m.km,m.duree));
 const unknown=m.segments.find(x=>x.band===8),down=m.segments.find(x=>x.band===0);
 const sample=x=>x?instruction(m,at((x.kmStart+x.kmEnd)/2,1)):null;
 return {depart:first,retard:slow,avance:fast,pause:instruction(m,stop),arrivee:last,penteInconnue:sample(unknown),descente:sample(down)};
}
export async function prepare(storage,options={}){const x=await previous(storage,options);x.report.version=VERSION;const m=modelFrom(x.report,x.view);x.report.simulationDynamique={etat:m?'disponible':'indisponible',mode:'simulation_locale_uniquement',gpsActif:false,validationNavigation:false,validationPrescription:false,horloge:'temps roule simule, pause exclue',regle:'Échauffement selon temps roulé ; retour au calme dès limite horaire ou kilométrique ; aucun rattrapage.',scenarios:m?scenarios(m):null};if(x.view)x.view.dynamic=m;return x;}
