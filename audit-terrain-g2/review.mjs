import {analyzeG2} from './audit.mjs';
import {reviewDuraFit} from './fit-observations.mjs';
export const JSON_LIMIT=8*1024*1024;
export const FIT_LIMIT=8*1024*1024;
const check=(x,m)=>{if(!x)throw Error(m)};
export async function reviewTerrain(json,fitBytes=null,{active=()=>true}={}){
 check(typeof json==='string'&&json.length<=JSON_LIMIT,'Diagnostic G2 trop volumineux ou invalide');
 check(active(),'Analyse interrompue');
 const g2=analyzeG2(JSON.parse(json));
 const reservations=[];
 if(g2.coverage.observedBuckets===0)reservations.push('Aucun relevé téléphone');
 if(g2.gps.moving===0)reservations.push('Aucun déplacement qualifié');
 if(g2.ble.heart.valid===0)reservations.push('Aucune mesure cardiaque valide');
 if(g2.ble.cadence.valid===0)reservations.push('Aucune mesure de cadence valide');
 if(g2.both.qualifiedMoving===0)reservations.push('Aucun témoin simultané en déplacement');
 if(g2.guide.finalPhase!=='suite')reservations.push('Séquence guidée incomplète');
 if(g2.stopReason!=='Arrêt volontaire'&&g2.stopReason!=='Limite 90 minutes')reservations.push('Clôture normale non attestée');
 let fit=null,fitError=null;
 if(fitBytes!==null){check(fitBytes instanceof Uint8Array&&fitBytes.length<=FIT_LIMIT,'Taille FIT invalide');
  try{fit=await reviewDuraFit(g2,fitBytes,{active});}catch(e){check(active(),'Analyse interrompue');fitError=String(e?.message??e).slice(0,200);reservations.push('FIT non exploitable par le décodeur');}
 }else reservations.push('FIT indépendant absent');
 check(active(),'Analyse interrompue');
 if(fit){if(fit.metadata.reportedOverlapMs===null||fit.metadata.reportedOverlapMs===0)reservations.push('Recouvrement temporel déclaré non établi');
  if(fit.observation.heart.valid===0||fit.observation.cadence.valid===0)reservations.push('Mesures FIT incomplètes');}
 return {schema:'G2-combined-review-v1',status:g2.issues.length||reservations.length?'a-examiner':'observations-disponibles',reservations,g2,fit,fitError,physicalSynchronizationProven:false,duraProtocolVerified:false,associationAuthorized:false,phaseAttributionAuthorized:false,learningEligible:false,persisted:false};
}
