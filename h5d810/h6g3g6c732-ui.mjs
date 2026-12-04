import {createGPSObserver} from './h6g3g6c732-gps.mjs';
export function renderGPSObservation(root,{beforeStart=()=>{}}={}){
 const $=name=>root.querySelector('[data-gps="'+name+'"]');
 const start=$('start'),stop=$('stop'),consent=$('consent');let geo;try{geo=navigator.geolocation;}catch{}
 const fmt=(n,d=0)=>Number.isFinite(n)?n.toFixed(d):'—';
 function paint(s){
  $('status').textContent=s.status;$('quality').textContent=s.quality;
  $('precision').textContent=s.accuracy===null?'—':fmt(s.accuracy,1)+' m';
  // Les coordonnées ne sont plus affichées dans C73.
  $('age').textContent=s.fix?fmt(Math.max(0,(Date.now()-s.fix.timestamp)/1000),1)+' s':'—';
  $('elapsed').textContent=s.active?Math.floor(s.seconds/60)+' min '+String(s.seconds%60).padStart(2,'0')+' s':'—';
  $('counts').textContent=`Positions reçues : ${s.received} · acceptées : ${s.accepted} · rejetées : ${s.rejected} · erreurs : ${s.errors} · signaux périmés : ${s.stale}`;
  $('motion').textContent=s.active?s.motion.label:'—';
  $('speed').textContent=s.active&&s.motion.speed!==null?fmt(s.motion.speed,1)+' km/h':'—';
  $('bearing').textContent=s.active&&s.motion.bearing!==null?fmt(s.motion.bearing,0)+'°':'—';
  $('reasons').textContent=`Doublons / ordre : ${s.reasons.ordre} · invalides : ${s.reasons.invalide} · périmées à réception : ${s.reasons.périmée} · imprécises : ${s.reasons.imprécise} · sauts : ${s.reasons.saut}`;
  const d=s.diagnostic,w=d.lastWindow;
  $('diagnostic').textContent=`Déplacements confirmés (épisodes) : ${d.episodes} · confirmations : ${d.confirmed} · retours à un déplacement non discernable : ${d.returns} · durée des fenêtres confirmées : ${fmt(d.confirmedSeconds,1)} s · vitesse maximale confirmée : ${d.maxSpeed===null?'—':fmt(d.maxSpeed,1)+' km/h'} · dernière vitesse confirmée : ${d.lastSpeed===null?'—':fmt(d.lastSpeed,1)+' km/h'} · dernier cap confirmé : ${d.lastBearing===null?'—':fmt(d.lastBearing,0)+'°'}`;
  $('windows').textContent=`Fenêtres analysées : ${d.windows} · sous le seuil : ${d.below} · candidates : ${d.candidates} · distance maximale d’une fenêtre : ${d.maxDistance===null?'—':fmt(d.maxDistance,1)+' m'} · dernière fenêtre : ${w?fmt(w.metres,1)+' m / seuil '+fmt(w.threshold,1)+' m / '+fmt(w.seconds,1)+' s / '+w.decision:'—'}`;
  $('blocks').textContent=`Confirmations en attente : ${d.awaiting} · direction ou vitesse instable : ${d.unstable} · interruptions du calcul : ${d.interruptions} · dernière interruption : ${d.lastInterruption??'—'}`;
  const a=d.lastAdaptive,m=d.maxDistanceWindow;
  $('adaptive').textContent=`Calcul adaptatif : ${d.adaptiveAttempts} tentatives · ${d.adaptiveConfirmed} confirmations lentes · ${d.fastConfirmed} confirmations rapides · dernière méthode confirmée : ${d.lastMode??'—'} · dernière tentative : ${a? a.decision+' ('+fmt(a.seconds,1)+' s par période ; '+fmt(a.first,1)+' / '+fmt(a.firstThreshold,1)+' m et '+fmt(a.second,1)+' / '+fmt(a.secondThreshold,1)+' m)':'—'} · fenêtre courte de distance maximale : ${m?fmt(m.metres,1)+' m / seuil '+fmt(m.threshold,1)+' m / '+fmt(m.seconds,1)+' s':'—'}`;
  start.disabled=s.active||!consent.checked||!geo||!window.isSecureContext;stop.disabled=!s.active;consent.disabled=s.active;
 }
 const observer=createGPSObserver({geo,secure:window.isSecureContext,visible:()=>!document.hidden,publish:paint});
 consent.onchange=()=>paint(observer.state());
 start.onclick=()=>{if(!consent.checked||document.hidden)return;beforeStart();observer.start();};
 stop.onclick=()=>observer.stop();
 const end=()=>{if(observer.state().active)observer.stop('Page quittée ou masquée : observation arrêtée.');};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)end();});window.addEventListener('pagehide',end);
 // Repaint only while the watch is active. No location persistence or export.
 setInterval(()=>observer.tick(),1000);
 paint(observer.state());if(!geo||!window.isSecureContext)$('status').textContent='Géolocalisation indisponible dans ce contexte.';
 return {stop:()=>{if(observer.state().active)observer.stop('Observation arrêtée avant un autre essai.');}};
}
