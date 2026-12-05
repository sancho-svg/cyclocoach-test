import {createLocalTrace} from './h6g3g6c76-trace.mjs';
import {renderTraceObservation} from './h6g3g6c77-observe-ui.mjs';
export function renderLocalTrace(root,{beforeStart=()=>{}}={}){
 const $=n=>root.querySelector('[data-c76="'+n+'"]'),consent=$('consent'),observation=$('observation');let geo;try{geo=navigator.geolocation;}catch{}
 const secure=window.isSecureContext,visible=()=>!document.hidden;
 const observe=renderTraceObservation(observation,{beforeStart:()=>{if(engine.state().phase)engine.cancel();beforeStart();}});
 function paint(s){$('status').textContent=s.message;$('quality').textContent=s.phase?`${s.samples} position(s) récentes · précision estimée : ${s.accuracy===null?'—':s.accuracy.toFixed(0)+' m'}`:s.ready?`Tracé temporaire : ${s.length.toFixed(0)} m · 2 repères · aucun fichier enregistré.`:s.hasA?'Point A disponible en mémoire.':'Aucun repère.';
  $('a').disabled=!consent.checked||!geo||!secure||!!s.phase||s.hasA||s.ready;$('b').disabled=!consent.checked||!geo||!secure||!!s.phase||!s.hasA||s.ready;$('cancel').disabled=!s.phase;consent.disabled=!!s.phase;observation.hidden=!s.ready;
 }
 const engine=createLocalTrace({geo,secure,visible,publish:paint,onTrace:item=>{observe.stop();observe.setEntries(item?[{name:'Tracé temporaire C77',parsed:{items:[item]}}]:[]);if(item){const select=observation.querySelector('[data-realtrace="select"]');select.value='1';select.dispatchEvent(new Event('change'));}}});
 function capture(which){if(!consent.checked||!visible())return;observe.stop();beforeStart();engine.capture(which);}
 $('a').onclick=()=>capture('A');$('b').onclick=()=>capture('B');$('cancel').onclick=()=>engine.cancel();$('clear').onclick=()=>{observe.stop();engine.clear();consent.checked=false;paint(engine.state());};consent.onchange=()=>paint(engine.state());
 function stop(){observe.stop();if(engine.state().phase)engine.cancel('Relevé interrompu. GPS arrêté.');}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});window.addEventListener('pagehide',()=>{stop();engine.clear();});setInterval(()=>engine.tick(),500);paint(engine.state());
 return {stop,clear:()=>{stop();engine.clear();consent.checked=false;paint(engine.state());}};
}
