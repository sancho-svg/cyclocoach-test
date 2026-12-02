export const VERSION='H6-G3G6.C2.7';
const finite=Number.isFinite;
export const localVoices=voices=>Array.from(voices??[]).filter(v=>v.localService===true&&String(v.lang).replace('_','-').toLowerCase()==='fr-fr');
export const localFrench=(voices,uri)=>{const a=localVoices(voices);return a.find(v=>v.voiceURI===uri)??a[0]??null;};
export const initialAlerts=()=>({phase:null,paused:false,arrival:false,seen:[],hydration:0,pendingHydration:false,cadence:null,candidate:null,candidateSince:0,lastCadence:-Infinity,climb:null});
const cadNumber=s=>{const a=String(s??'').match(/\d+/g)?.map(Number);return a?.length?a.reduce((x,y)=>x+y,0)/a.length:null;};
const cadText=s=>String(s).replace(/[–—-]/g,' à ');
// Horloge de roulage simulée. Pas de capteur réel, ni de manœuvre routière inférée.
export function alerts(s,q,model,{ready=true}={}){
 if(!q||!finite(q.km)||!finite(q.minutesRoulees)||q.minutesRoulees<0||s.arrival)return {state:s,event:null};
 const n={...s,seen:[...s.seen]},t=q.minutesRoulees,events=[];
 const add=(id,text)=>events.push({id,text});
 const once=(id,text)=>{if(!n.seen.includes(id)){n.seen.push(id);add(id,text);}};
 if(q.etat==='arrivee'){n.arrival=true;n.pendingHydration=false;return {state:n,event:ready?{id:'arrivee',text:'Destination atteinte. Entraînement terminé.'}:null};}
 if(q.etat==='pause'){if(!n.paused)add('pause','Pause.');n.paused=true;n.candidate=null;return {state:n,event:ready?events[0]??null:null};}
 if(n.paused){n.paused=false;add('reprise','Reprise.');}
 if(q.phase&&n.phase!==q.phase){if(n.phase!==null)add('phase',q.phase==='Retour au calme'?'Retour au calme. Réduisez l’effort.':q.phase==='Travail principal'?'Début du travail principal.':q.phase+'.');n.phase=q.phase;}
 const c=q.prochaineMontee,climbs=model?.climbs??[];
 if(n.climb!==null&&climbs.some(x=>x.numero===n.climb&&q.km>=x.kmSommet)){once('sommet-'+n.climb,'Sommet atteint.');n.climb=null;}
 if(c?.etat==='en_cours'){n.climb=c.numero;once('debut-'+c.numero,'Début de montée.');if(finite(c.distanceSommetMetres)&&c.distanceSommetMetres>0&&c.distanceSommetMetres<=200)once('approche-sommet-'+c.numero,'Sommet dans '+(Math.round(c.distanceSommetMetres/10)*10)+' mètres.');}
 else if(c?.etat==='a_venir'&&finite(c.distanceMetres)&&c.distanceMetres>0&&c.distanceMetres<=300){const cl=climbs.find(x=>x.numero===c.numero);const len=cl?Math.round((cl.kmSommet-cl.kmDebut)*1000/10)*10:null;const grade=finite(c.penteMoyenne)?Math.round(c.penteMoyenne*10)/10:null;once('montee-'+c.numero,'Montée dans '+(Math.round(c.distanceMetres/10)*10)+' mètres.'+(len&&grade!==null?' '+len+' mètres à '+String(grade).replace('.',',')+' pour cent.':''));}
 const target=q.cadence??null;
 if(!target){n.candidate=null;}else if(n.cadence===null){n.cadence=target;n.lastCadence=t;}else if(Math.abs(cadNumber(target)-cadNumber(n.cadence))>=3){if(n.candidate!==target){n.candidate=target;n.candidateSince=t;}else if(t-n.candidateSince>=.5&&t-n.lastCadence>=2){add('cadence','Cadence cible : '+cadText(target)+'.');n.cadence=target;n.lastCadence=t;n.candidate=null;}}else n.candidate=null;
 const due=Math.floor((t+1e-8)/10);if(due>n.hydration){n.hydration=due;n.pendingHydration=true;}
 // Une seule annonce à la fois. Hydratation différée, jamais une rafale de rappels manqués.
 let event=ready?(events[0]??null):null;
 if(ready&&!event&&n.pendingHydration){event={id:'hydratation',text:'Hydratation.'};n.pendingHydration=false;}
 return {state:n,event};
}
export function safeGuide(voice,state){return {mode:'simulation_locale_uniquement',instructionsRoutieresConservees:0,instructionRoutiereDisponible:false,annoncesCourbes:false,annoncesFC:false,correctionCadenceReelle:false,voixLocaleFrancaise:!!voice.local,langueVoix:voice.local?'fr-FR':null,voixActivee:!!voice.enabled,testsVocauxLances:voice.started,testsVocauxTermines:voice.ended,testsVocauxTerminesHorsReseauDeclare:voice.offlineEnded,erreursVocales:voice.errors,annoncesSimulationLancees:voice.announcements,rappelsHydratationLances:voice.hydration??0,intervalleHydratationMinutesRoulees:10,hydratationEnAttente:!!state.pendingHydration,validationNavigation:false,coordonneesMasquees:true};}
