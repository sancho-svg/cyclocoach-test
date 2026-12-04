import {createGPSObserver} from './h6g3g6c72-gps.mjs';
export function renderGPSObservation(root,{beforeStart=()=>{}}={}){
 const $=name=>root.querySelector('[data-gps="'+name+'"]');
 const start=$('start'),stop=$('stop'),consent=$('consent');let geo;try{geo=navigator.geolocation;}catch{}
 const fmt=(n,d=0)=>Number.isFinite(n)?n.toFixed(d):'—';
 function paint(s){
  $('status').textContent=s.status;$('quality').textContent=s.quality;
  $('precision').textContent=s.accuracy===null?'—':fmt(s.accuracy,1)+' m';
  $('latitude').textContent=s.fix?fmt(s.fix.latitude,5):'—';$('longitude').textContent=s.fix?fmt(s.fix.longitude,5):'—';
  $('age').textContent=s.fix?fmt(Math.max(0,(Date.now()-s.fix.timestamp)/1000),1)+' s':'—';
  $('elapsed').textContent=s.active?Math.floor(s.seconds/60)+' min '+String(s.seconds%60).padStart(2,'0')+' s':'—';
  $('counts').textContent=`Positions reçues : ${s.received} · acceptées : ${s.accepted} · rejetées : ${s.rejected} · erreurs : ${s.errors} · signaux périmés : ${s.stale}`;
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
