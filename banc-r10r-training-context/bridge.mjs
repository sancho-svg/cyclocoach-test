import {inspectConfirmations,review} from '../banc-r10o-local-confirmations/bridge.mjs';
import {trainingContext} from './context.mjs';
const unknown={fatigue:'unknown',legs:'unknown',sleep:'unknown',stress:'unknown',health:'unknown'};
export async function inspectContext(now,options={}){
 const state=await inspectConfirmations(now,options),v=review(state),ctx=trainingContext(v.t,unknown);
 return {trend:v.t,report:{...v.report,schema:'R10R-training-context-review-v1',contextVerified:true,fitnessEstimated:false,fatigueEstimated:false,recoveryEstimated:false,activePrescription:false,personalFeelingsExported:false},display:displayContext(ctx)};
}
export function displayContext(c){
 const fmt=x=>x===null?'indisponible':x.toFixed(2);
 const names={higher:'hausse conditionnelle',lower:'baisse conditionnelle',equal:'égale',overlap:'indéterminée (intervalles chevauchants)',unknown:'indisponible'};
 const safety={'stop-and-seek-medical-help':'Symptôme préoccupant signalé : ne pas s’entraîner ; demander une aide médicale adaptée (urgence : 15 ou 112).','defer-intensity-review':'Douleur, maladie ou fatigue élevée signalée : suspendre l’intensité et examiner la situation.','review-before-intensity':'Signaux à examiner avant un effort intense.','insufficient-context':'Contexte insuffisant : aucune récupération présumée.','no-reported-alert':'Aucune alerte déclarée ; ne constitue pas un feu vert médical ou sportif.'};
 return ['CHARGE CYCLISTE — scénario conditionnel',...Object.values(c.periods).map(p=>p.days+' jours : '+p.confirmedDays+'/'+p.days+' jours confirmés ; '+p.recordedDays+' jours avec vélo ; charge des séances enregistrées '+fmt(p.recordedLower)+' à '+fmt(p.recordedUpper)+' min équiv. ; moyenne quotidienne complète '+fmt(p.meanLower)+' à '+fmt(p.meanUpper)),'Tendance 7 / 35 jours : '+names[c.direction],'Activités enregistrées aujourd’hui : '+c.todayRecorded,'RESSENTI AVANT SÉANCE — non enregistré',safety[c.caution],'Aucun score de forme, fatigue ou récupération. Aucune prescription active.'].join('\n');
}
export function reviewFeel(state,feel){return displayContext(trainingContext(state.trend,feel))}
