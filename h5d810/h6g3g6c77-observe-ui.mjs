import {matcherForGPX} from './h6g3g6c75-observe.mjs';
import {createDeviationObservation} from './h6g3g6c77-events.mjs';
export function renderTraceObservation(root,{beforeStart=()=>{}}={}){
 const $=n=>root.querySelector('[data-realtrace="'+n+'"]'),select=$('select'),consent=$('consent'),start=$('start'),stop=$('stop');
 let choices=[],usable=false,geo;try{geo=navigator.geolocation;}catch{}
 const fmt=(n,d=0)=>Number.isFinite(n)?n.toFixed(d):'—',dist=n=>Number.isFinite(n)?fmt(n)+' m':'—';
 function paint(s){
  const m=s.match;$('status').textContent=s.message;$('match').textContent=m.status;
  $('distance').textContent=dist(m.distance);$('progress').textContent=dist(m.progress);$('remaining').textContent=dist(m.remaining);$('part').textContent=fmt(m.part);
  $('accuracy').textContent=dist(s.accuracy);$('age').textContent=Number.isFinite(s.age)?fmt(s.age,1)+' s':'—';
  $('detail').textContent=`Positions reçues : ${s.received} · acceptées GPS : ${s.accepted} · rejetées GPS : ${s.rejected} · erreurs : ${s.errors} · évaluées sur tracé : ${s.evaluated} · branches candidates : ${m.candidates} · écarts successifs : ${m.offCount}`;
  const e=s.events;$('eventStatus').textContent=e.status;$('eventDetail').textContent=`Écarts confirmés : ${e.confirmed} · départs observés : ${e.departures} · écarts sans départ observé : ${e.initial} · retours confirmés : ${e.returns} · épisodes interrompus : ${e.interrupted} · positions du retour en cours : ${e.returnCount}`;
  start.disabled=s.active||!consent.checked||!usable||!geo||!window.isSecureContext;
  select.disabled=s.active;consent.disabled=s.active;stop.disabled=!s.active;
 }
 const engine=createDeviationObservation({geo,secure:window.isSecureContext,visible:()=>!document.hidden,publish:paint});
 function chosen(){
  consent.checked=false;usable=false;const c=choices[Number(select.value)-1];let info='Choisis un tracé GPX.';
  if(c){try{const m=matcherForGPX(c.item);usable=true;info=`${c.item.type==='trace'?'Trace':'Itinéraire géométrique non routé'} · ${dist(m.total)} · ${c.item.segments.length} segment(s).`;}catch(e){info='Non pris en charge : '+e.message;}}
  $('selection').textContent=info;paint(engine.state());
 }
 select.onchange=chosen;consent.onchange=()=>paint(engine.state());
 start.onclick=()=>{const c=choices[Number(select.value)-1];if(!c||!usable||!consent.checked||document.hidden||engine.state().active)return;beforeStart();engine.start(c.item);};
 stop.onclick=()=>{engine.stop();consent.checked=false;paint(engine.state());};
 const end=()=>{if(engine.state().active){engine.stop('Page quittée ou masquée : observation arrêtée.');consent.checked=false;paint(engine.state());}};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)end();});window.addEventListener('pagehide',end);setInterval(()=>engine.tick(),500);
 function setEntries(entries){
  if(engine.state().active)engine.stop('Liste GPX actualisée : observation arrêtée.');
  engine.resetDiagnostic();choices=[];select.replaceChildren(new Option('Choisir le tracé temporaire','0'));
  for(const entry of entries)for(const [i,item] of entry.parsed.items.entries()){
   choices.push({item});select.add(new Option(`${entry.name} — ${i+1}. ${item.name||item.type}`,String(choices.length)));
  }chosen();
 }
 paint(engine.state());
 return {setEntries,stop:()=>{if(engine.state().active){engine.stop('Observation arrêtée avant un autre essai.');consent.checked=false;paint(engine.state());}}};
}
