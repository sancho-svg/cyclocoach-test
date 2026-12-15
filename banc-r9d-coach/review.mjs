// R9D: explanatory coach preview. No modification of an existing plan or active DB.
import {inspectContext} from '../banc-r9a-contexte/bridge.mjs';
import {publicSummary as contextSummary} from '../banc-r9a-contexte/context.mjs';
import {evolution,publicSummary as evolutionSummary} from '../banc-r9c-evolution/evolution.mjs';
const check=(x,m)=>{if(!x)throw Error(m)};
const modes=['strict','provisional-interior','conditional-candidate'];
export function guidance(c){
 check(c?.schema==='R9A-coach-context-v1'&&c.readOnly===true&&Number.isSafeInteger(c.ageDays)&&c.ageDays>=0&&c.currentDayAligned===(c.ageDays===0)&&Object.keys(c.permissions).length===5&&Object.values(c.permissions).every(v=>v===false),'Contexte non admissible');
 for(const m of modes){const e=c.evidence[m];check(e&&['pairedFine','pairedGeneral','indoorDriftComparableRides','indoorPower60MinRides'].every(k=>Number.isSafeInteger(e[k])&&e[k]>=0),'Preuves invalides');}
 return {archiveAgeDays:c.ageDays,currentCalendarUseAuthorized:false,maintainExistingGrid:true,automaticPrescriptionAuthorized:false,automaticLearningAuthorized:false,recoveryEstimated:false,fitnessChangeInferred:false,powerTransferToRoadAuthorized:false,notes:[
 c.currentDayAligned?'Historique ancré au jour UTC actuel ; exhaustivité des activités non garantie.':'Historique arrêté '+c.ageDays+' jour(s) avant le jour UTC de consultation. Ne pas interpréter ses fenêtres comme les jours calendaires actuels.',
 'Conserver la grille de cadence active ; aucune modification automatique.',
 modes.every(m=>c.evidence[m].pairedFine===0)?'Aucune comparaison fine répétée admissible : ne pas désigner une cadence optimale.':'Comparaisons fines descriptives seulement : aucune conclusion causale.',
 modes.every(m=>c.evidence[m].indoorDriftComparableRides===0)?'Pas de dérive cardiaque comparable en intérieur.':'Dérive cardiaque descriptive, conditions environnementales non contrôlées.',
 'Les watts mesurés en intérieur ne sont pas transposables à la route.',
 'Les durées historiques ne constituent ni un score de récupération ni une mesure de progression physiologique.'
 ]};
}
export function reviewContext(c){const e=evolution(c),g=guidance(c);return {schema:'R9D-coach-preview-v1',context:c,evolution:e,guidance:g,activePlanModified:false,persisted:false};}
export async function inspectCoach(bundle,asOf,options={}){return reviewContext(await inspectContext(bundle,asOf,options));}
export function publicSummary(r){return {schema:r.schema,context:contextSummary(r.context),evolution:evolutionSummary(r.evolution),guidance:{...r.guidance,notes:undefined},activePlanModified:false,persisted:false};}
export function lines(r){
 const out=['Aperçu du coach — aucune prescription appliquée.',...r.guidance.notes,'','Volume par période, en minutes déclarées normalisées sur 7 jours.'];
 for(const [kind,modes] of Object.entries(r.evolution.groups))for(const [mode,g] of Object.entries(modes)){if(!g.recent.files&&!g.prior.files&&!g.older.files)continue;const fmt=x=>x===null?'indisponible':x.toFixed(1);out.push(kind+' / '+mode,'7 j : '+fmt(g.recent.declaredMinutesPerWeek)+' min/sem | 21 j précédents : '+fmt(g.prior.declaredMinutesPerWeek)+' min/sem | 14 j antérieurs : '+fmt(g.older.declaredMinutesPerWeek)+' min/sem','Couverture 7 j : '+fmt(g.recent.coveragePercent)+' % | 21 j : '+fmt(g.prior.coveragePercent)+' %');}
 return out.join('\n')+'\n\n'+JSON.stringify(publicSummary(r),null,2);
}
