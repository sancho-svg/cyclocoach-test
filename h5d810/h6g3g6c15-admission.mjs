import {classify,geometryGate,BORDER_METRES} from './h6g3g6c-search.mjs';
import {inspectBoundary} from './h6g3g6c14-frontiere.mjs';
import {analyzeConnector,RULES} from './h6g3g6b-connect.mjs';
import {decode,KEY} from './h6g3g6c13-store.mjs';
export const VERSION='H6-G3G6.C1.5';
const EPS=1e-5, near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=EPS;
// Nouveau filtre versionné : aucune modification des versions historiques.
export function refinedGeometryGate(route){
 const old=geometryGate(route), base={...old,statutInitial:old.statut,metresNonExemptesBruts:old.metresNonExemptes,metresNonExemptesAffines:old.metresNonExemptes,metresReclasses:0,correctionAppliquee:false,necessiteProuvee:false,identiteRoutiereProuvee:false};
 if(old.statut!=='frontiere_a_verifier')return {...base,motif:'hors_frontiere'};
 try{
  const a=analyzeConnector(route),v=inspectBoundary(route),c=a.raccord,T=a.distanceGeometriqueMetres,L=v.longueurACouvrirMetres,non=a.intervallesClasses.filter(x=>x.type==='repetition_non_exemptee');
  const limit=Math.min(RULES.raccordMaxMetres,T*RULES.partMax),start=T-L,cut=T-c.longueurCommuneVerifieeMetres;
  const proof=v.decision==='concordance_numerique_documentee'&&v.concordance?.concordanceContinue===true&&v.concordance.ecartMaxProjeteMetres<=v.concordance.toleranceNumeriqueMetres&&near(v.concordance.longueurExamineeMetres,L)&&v.mesures?.length===4&&v.mesures.slice(1).every(s=>!s.depasseLimite&&s.longueurMetres+s.pasMetres>=L-EPS);
  const geometry=c.statut==='raccord_potentiel'&&c.fermetureMetres<=RULES.fermetureMaxMetres&&L>=RULES.longueurMinMetres&&L<=limit&&T-2*L>=RULES.boucleCentraleMinMetres&&old.frontiereMetres>0&&old.frontiereMetres<=BORDER_METRES+1e-6&&near(L-c.longueurCommuneVerifieeMetres,old.frontiereMetres);
  const onlyResidual=non.length===1&&non[0].sens==='sens_inverse'&&near(non[0].kmDebut*1000,start)&&near(non[0].kmFin*1000,cut)&&near((non[0].kmFin-non[0].kmDebut)*1000,old.metresNonExemptes)&&near(a.metresRepetesNonExemptes,old.frontiereMetres);
  const audit={decision:v.decision,longueurRaccordInitialMetres:c.longueurCommuneVerifieeMetres,longueurRaccordAffineeMetres:L,limiteRaccordMetres:limit,boucleCentraleMetres:T-2*L,concordance:v.concordance,mesures:v.mesures,intervalleResiduel:v.intervalleResiduel};
  if(!proof||!geometry||!onlyResidual)return {...base,motif:'preuve_insuffisante',audit};
  return {...base,statut:'raccord_affine_conforme',admissible:true,motif:'residu_terminal_documente',metresReclasses:old.metresNonExemptes,metresNonExemptesAffines:0,correctionAppliquee:true,audit};
 }catch{return {...base,motif:'diagnostic_indisponible'};}
}
export function classifyRefined(route,model,t,start){const initial=classify(route,model,t,start);const base={...initial,statutInitial:initial.statut,admissibleInitial:initial.admissible,geometrieInitiale:initial.geometrie??null,necessiteRoutiereProuvee:false,identiteRoutiereProuvee:false,validationNavigation:false};if(!initial.geometrie)return base;
 try{const geometrie=refinedGeometryGate(route);const admissible=geometrie.admissible&&initial.cibles==='conforme';return {...base,geometrie,admissible,statut:!geometrie.admissible?geometrie.statut:admissible?'candidat':'rejet_cibles',admissionModifiee:admissible!==initial.admissible};}catch{return {...base,admissible:false,statut:'indisponible',admissionModifiee:false};}}
export function readAdmission(storage){const raw=storage.getItem(KEY),x=decode(raw);if(!x)throw Error('Sauvegarde absente.');const s=x.session,entries=[...s.rounds.flatMap(r=>r.entries),...(s.repair?.entries??[])];if(entries.length>12)throw Error('Nombre de tracés invalide.');const parcours=entries.map(e=>classifyRefined(e.route,x.model,s.target,Date.parse(x.start)));if(storage.getItem(KEY)!==raw)throw Error('Sauvegarde modifiée pendant la lecture.');return {version:VERSION,source:'Sauvegarde G6.C1.3',lots:s.rounds.length,corrections:s.repair?.entries.length??0,traces:entries.length,requetesHistorique:s.rounds.reduce((n,r)=>n+r.requests,0)+(s.repair?.requests??0),interruption:!!x.interrupted,admissiblesAvant:parcours.filter(p=>p.admissibleInitial).length,admissiblesApres:parcours.filter(p=>p.admissible).length,nouvellesAdmissions:parcours.filter(p=>p.admissible&&!p.admissibleInitial).length,frontieresResolues:parcours.filter(p=>p.geometrie?.correctionAppliquee).length,parcours,coordonneesMasquees:true,requetesRoutage:0,ecrituresRecherche:0,ecrituresFIT:0,ecrituresSuivi:0,validationNavigation:false,necessiteRoutiereProuvee:false};}
