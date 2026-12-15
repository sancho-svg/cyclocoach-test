// R10B — Catalogue versionné, fiches de simulation. Aucun nouveau droit de prescription.
import {rank} from '../banc-r10a-strategy/decision.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const rows=[
 ['rest','Repos','Préserver la santé','Ne pas compenser une séance manquée','repos','Cycliste au repos, vélo posé','Aucun effort imposé','not-applicable',true],
 ['recovery','Roulage souple','Rester très à l’aise','Observer les sensations','roulage-souple','Cycliste détendu sur route calme','Effort très facile, sans obligation de terminer','easy',true],
 ['endurance','Endurance fondamentale','Maintenir un effort régulier','Gestion de l’effort','endurance','Cycliste sur une route ouverte et tranquille','Conversation possible, effort confortable','easy',true],
 ['cadence','Vélocité et coordination','Pédaler souplement','Préserver une intensité facile','cadence','Gros plan sur pédales et manivelle','Souplesse sans chercher une cadence record','easy',true],
 ['long','Endurance longue et durabilité','Maintenir un effort durable','Gestion alimentation et hydratation','longue-distance','Route vers l’horizon','Régularité et tolérance à la durée','pending',false],
 ['progressive','Endurance progressive','Gérer une progression d’effort','Régularité','progressive','Route au relief progressif','Progression graduelle sans rattrapage','pending',false],
 ['climb','Travail en montée','Efficience et VAM contextualisées','Gestion des braquets','montee','Route asphaltée en lacets en montagne','Montées comparables et effort maîtrisé','pending',false],
 ['rolling','Sortie vallonnée','Adaptation aux changements de pente','Régularité','vallons','Collines et route ondulante','Transitions souples sans accélérations imposées','pending',false],
 ['tempo','Tempo','Soutenir un effort maîtrisé','Gestion de l’allure','tempo','Cycliste concentré sur route régulière','Intensité individualisée à établir','pending',false],
 ['threshold','Seuil progressif','Travailler la tolérance aux efforts soutenus','Gestion de l’effort','seuil','Cycliste en effort soutenu contrôlé','Référence et prérequis individuels nécessaires','pending',false],
 ['aerobic','Capacité aérobie','Développer la capacité aérobie','Régularité des répétitions','aerobie','Cycliste sur une montée régulière','Aucune VO2max estimée sans preuve','pending',false],
 ['muscular','Endurance musculaire adaptée','Tolérer les efforts musculaires','Souplesse et technique','musculaire','Transmission et pente modérée','Éviter la force excessive et les douleurs','pending',false],
 ['variation','Variations d’allure','Maîtriser les changements de rythme','Gestion de l’effort','variations','Cycliste sur route dégagée','Aucun sprint maximal ni rattrapage','pending',false],
 ['repeat','Répétition d’efforts','Répéter des efforts maîtrisés','Récupération entre efforts','repetition','Cyclistes sur un relief répétitif','Répétitions adaptées et arrêt si nécessaire','pending',false],
 ['regularity','Régularité et efficience','Stabiliser l’effort à contexte comparable','Vitesse contextualisée','regularite','Cycliste sur une route régulière','Comparaisons à conditions comparables','pending',false],
 ['nutrition','Gestion alimentation et hydratation','Répéter une stratégie de ravitaillement','Confort digestif et endurance','ravitaillement','Bidon et ravitaillement cycliste','Tolérance et disponibilité énergétique','pending',false],
 ['event','Préparation cyclosportive','Préparer les contraintes de l’épreuve','Gestion effort et ravitaillement','cyclosportive','Cyclistes sur parcours montagneux','Stratégie liée au parcours et au calendrier','pending',false],
 ['free','Sortie libre','Rouler sans défi imposé','Plaisir et sécurité','libre','Cycliste sur petite route paisible','Aucun objectif de performance imposé','pending',false]
];
export const CATALOG=Object.freeze(rows.map(([id,title,main,secondary,visualKey,visualBrief,criterion,intensity,selectable])=>Object.freeze({id,title,main,secondary,visualKey,visualBrief,criterion,intensity,selectable,visualStatus:'pending',environments:Object.freeze(id==='rest'?[]:id==='rolling'?['road']:['road','indoor'])})));
const find=id=>CATALOG.find(x=>x.id===id);
const phase=(minutes,label,effort)=>({minutes,label,effort});
function phases(id,n){
 if(id==='rest'){check(n===0,'Repos sans durée de roulage');return []}
 check(Number.isSafeInteger(n)&&n>=30&&n<=120,'Durée non admissible');
 const a=id==='recovery'?5:10,z=id==='recovery'?5:10;
 return [phase(a,'Mise en route','Très facile'),phase(n-a-z,id==='cadence'?'Coordination souple':id==='endurance'?'Endurance régulière':'Roulage souple',id==='recovery'?'Très facile':'Facile, sans forcer'),phase(z,'Retour au calme','Très facile')];
}
function range(x){return Array.isArray(x)&&x.length===2&&x.every(Number.isFinite)&&x[0]>=0&&x[1]>=x[0]}
export function volume(env,n,scenario=null){
 check(['road','indoor','unknown'].includes(env),'Contexte inconnu');
 if(n===0)return {status:'not-applicable',km:null,gain:null,source:null};
 if(env!=='road')return {status:env==='indoor'?'not-applicable':'pending',km:null,gain:null,source:null};
 if(scenario===null)return {status:'pending',km:null,gain:null,source:null};
 check(scenario.schema==='R10B-fictional-volume-v1'&&range(scenario.speed)&&scenario.speed[0]>0&&scenario.speed[1]<=60&&range(scenario.gainPerHour)&&scenario.gainPerHour[1]<=2500,'Hypothèse fictive invalide');
 const bound=(x)=>[Math.floor(x[0]*n/60),Math.ceil(x[1]*n/60)];
 return {status:'synthetic-example',km:bound(scenario.speed),gain:bound(scenario.gainPerHour),source:'synthetic-assumptions-not-personal'};
}
export function cards(r,input,scenario=null){
 const p=rank(r,input);
 const convert=c=>{
  const f=find(c.id);check(f?.selectable&&c.eligible,'Famille non autorisée');
  const v=volume(input.environment,c.minutes,scenario),parts=phases(c.id,c.minutes);
  check(parts.reduce((s,x)=>s+x.minutes,0)===c.minutes,'Phases divergentes');
  return {id:f.id,title:f.title,minutes:c.minutes,main:f.main,secondary:f.secondary,criterion:f.criterion,why:c.reason,environment:input.environment,volume:v,phases:parts,visual:{key:f.visualKey,brief:f.visualBrief,status:f.visualStatus},stopRule:c.id==='rest'?'Aucune séance à rattraper.':'Interrompre si douleur, malaise ou conditions dangereuses. Ne pas chercher à rattraper une moyenne.',cadenceGridChanged:false,provisional:true,activated:false};
 };
 return {schema:'R10B-cards-v1',recommended:convert(p.selected),alternatives:p.alternatives.map(convert),activities:p.context.activities,syntheticVolume:scenario!==null,completePrescription:false,requiresDayReview:true,persisted:false,activated:false};
}
export function publicResult(c){
 const all=[c.recommended,...c.alternatives];return {selected:c.recommended.id,alternatives:c.alternatives.map(x=>x.id),phaseTotalsValid:all.every(x=>x.phases.reduce((s,p)=>s+p.minutes,0)===x.minutes),visualKeysDefined:all.every(x=>x.visual.key&&x.visual.status==='pending'),outdoorRangesPresent:all.every(x=>x.environment!=='road'||x.minutes===0||x.volume.status==='synthetic-example'&&range(x.volume.km)&&range(x.volume.gain)),rangeStatus:c.recommended.volume.status,active:false};
}
