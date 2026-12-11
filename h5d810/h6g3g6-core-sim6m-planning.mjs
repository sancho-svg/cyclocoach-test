// Moteur pur de planification fictive. Aucun accès aux données personnelles ni à l'horloge.
export const DAYS=['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'];
export const DEMO=Object.freeze({mode:'simulation',week:'2026-12-14',available:[1,3,6],weeklyBaseline:240,fatigue:1,sensations:'bonnes',previousDayRode:false,alert:false});
const integer=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
function monday(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error('Date de lundi invalide');const t=Date.parse(s+'T00:00:00Z');if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==s||new Date(t).getUTCDay()!==1)throw Error('Date de lundi invalide');return t}
function candidates(history){if(history?.learning?.mode!=='simulation'||history.learning.gridChangeAllowed!==false||history.learning.windowsComparable!==true||history.learning.sessions<6||!Array.isArray(history.learning.pairs))return [];
 const p=history.learning.pairs.filter(x=>x.pairedOld===3&&x.pairedRecent===3&&x.pairedSessions===6&&Number.isFinite(x.minDelta)&&Number.isFinite(x.maxDelta)&&Number.isFinite(x.deltaPercent)&&x.minDelta<=x.deltaPercent&&x.deltaPercent<=x.maxDelta&&Number.isFinite(x.gradeBand)&&x.gradeBand>=0&&x.gradeBand<=15&&integer(x.heartBand,30,245)&&integer(x.cadenceA,40,120)&&integer(x.cadenceB,40,120)&&x.cadenceB-x.cadenceA===5&&((x.minDelta>2&&x.candidateBand===x.cadenceB)||(x.maxDelta< -2&&x.candidateBand===x.cadenceA)));
 // Pas de sélection arbitraire entre plusieurs hypothèses : demander des observations supplémentaires.
 return p.length===1?p:[];
}
export function schedule(input,history=null){
 if(input?.mode!=='simulation')throw Error('Simulation exclusivement');const start=monday(input.week);
 if(!Array.isArray(input.available)||input.available.some(x=>!integer(x,0,6))||new Set(input.available).size!==input.available.length)throw Error('Disponibilités invalides');
 if(input.weeklyBaseline!==null&&!integer(input.weeklyBaseline,0,1200))throw Error('Volume de référence invalide');
 if(input.fatigue!==null&&!integer(input.fatigue,1,5))throw Error('Fatigue invalide');
 if(!['bonnes','moyennes','mauvaises','inconnues'].includes(input.sensations)||![true,false,null].includes(input.previousDayRode)||typeof input.alert!=='boolean')throw Error('Contexte invalide');
 const baseline=input.weeklyBaseline,known=baseline!==null&&input.fatigue!==null&&input.sensations!=='inconnues',fresh=known&&input.fatigue<=2&&input.sensations==='bonnes',rest=input.alert||input.fatigue===5||input.sensations==='mauvaises'||baseline===0,recovery=!rest&&(input.fatigue===4||!known),cautious=!rest&&!recovery&&!fresh;
 const budget=rest?0:recovery?Math.min(baseline??40,40):cautious?Math.floor(baseline*.7):baseline;
 const limit=rest?0:recovery?30:cautious?60:90,maxSessions=recovery?2:3;
 const days=DAYS.map((day,i)=>({day,date:new Date(start+i*86400000).toISOString().slice(0,10),available:input.available.includes(i),type:'Repos',minutes:0,intensity:'—',reason:input.available.includes(i)?'Jour disponible non retenu.':'Jour indisponible.',phases:[]}));
 let slots=[];for(let i=0;i<7;i++){if(!days[i].available)continue;if(i===0&&input.previousDayRode!==false){days[i].reason='Repos : activité de la veille effectuée ou inconnue.';continue}if(slots.at(-1)===i-1){days[i].reason='Repos : espacement des séances.';continue}if(slots.length<maxSessions)slots.push(i)}
 if(rest){for(const d of days)if(d.available)d.reason=input.alert?'Signal d’alerte : aucun entraînement proposé.':baseline===0?'Reprise non planifiée sans référence positive.':'Fatigue ou sensations défavorables : repos.';slots=[]}
 // Réserver d'abord les créneaux espacés, puis limiter la durée selon le budget.
 const n=Math.min(slots.length,Math.floor(budget/20));slots=slots.slice(0,n);
 let remaining=budget;const p=fresh?candidates(history):[],candidate=p[0]??null;
 for(let k=0;k<slots.length;k++){const i=slots[k],d=days[i],minutes=Math.min(limit,Math.floor(remaining/(slots.length-k)/5)*5);if(minutes<20)continue;remaining-=minutes;
 const trial=!!candidate&&k===1&&minutes>=60&&fresh;
 d.type=recovery?'Récupération douce facultative':trial?'Endurance avec option d’essai': 'Endurance facile';d.minutes=minutes;d.intensity=recovery?'Très facile, sans objectif de performance':'Facile, conversation possible';d.reason=recovery?'Contexte incomplet ou fatigue élevée : durée réduite.':trial?'Historique fictif concordant : option de comparaison, non activée.':cautious?'Fatigue ou sensations moyennes : volume réduit.':'Contexte favorable, volume de référence non dépassé.';
 d.phases=[{name:'Échauffement facile',minutes:Math.min(10,minutes/2)},{name:recovery?'Roulage très doux':'Endurance facile',minutes:minutes-2*Math.min(10,minutes/2)},{name:'Retour au calme',minutes:Math.min(10,minutes/2)}].filter(x=>x.minutes>0);
 if(trial)d.experiment={status:'proposition non activée',gradeBand:candidate.gradeBand,heartBand:candidate.heartBand,referenceBand:candidate.candidateBand===candidate.cadenceA?candidate.cadenceB:candidate.cadenceA,candidateBand:candidate.candidateBand,pairedSessions:6,observedDeltaPercent:candidate.deltaPercent,protocol:'À confirmer séparément : deux passages de 5 min à allure facile, sur pente comparable, avec 5 min faciles entre les passages. Ne pas forcer une cadence, une FC ou une vitesse. Renoncer si inconfort, trafic ou conditions défavorables.',changesGrid:false};
 }
 const total=days.reduce((a,d)=>a+d.minutes,0);return {mode:'simulation',week:input.week,days,weeklyMinutes:total,weeklyBudget:budget,baselineMinutes:baseline,baselineSource:'Saisie fictive indépendante ; les séances accélérées ne représentent pas une semaine réelle.',context:rest?'repos':recovery?'récupération prudente':cautious?'volume réduit':'endurance facile',candidateAvailable:!!candidate,gridChangeAllowed:false,method:'Règles provisoires non médicales : maximum 3 séances espacées ; 90 min par séance en contexte favorable, 60 min en contexte moyen, 30 min en récupération ; aucune hausse du volume de référence ; aucun effort intense. Le programme ne se substitue pas à une prescription réelle.'};
}
