import {PriorityPilot} from './h6g3g6c53-priority.mjs';
import {voiceEngine} from './h6g3g6c451-voice.mjs';
export const scenarios=[
 {id:'pause',name:'1. Hydratation et pause',expected:'Silence pendant 5 min de roulage et 5 min de pause, puis « Hydratation » après 5 min de roulage supplémentaires.'},
 {id:'cadroad',name:'2. Navigation avant cadence',expected:'Correction « rajoute une dent » éventuellement amorcée, puis « tournez à droite ». Pas de répétition de cadence.'},
 {id:'waterroad',name:'3. Navigation avant hydratation',expected:'« Hydratation » éventuellement amorcée, puis « tournez à droite », puis « Hydratation » après dégagement.'},
 {id:'waterdone',name:'4. Pas de rappel en double',expected:'« Hydratation » entièrement, puis « tournez à droite ». Ensuite silence.'},
 {id:'reroute',name:'5. Recalcul et hydratation',expected:'« Hors parcours », « Itinéraire recalculé », « Parcours retrouvé », puis « Hydratation » à 10 min de roulage.'},
 {id:'loss',name:'6. Perte de cadence',expected:'Correction éventuellement amorcée puis interrompue ; aucun autre message.'}
];
const advice={direction:'easier',source:'simulation'};
const check=(condition,message)=>{if(!condition)throw Error(message);};
// All inputs are synthetic. Wait functions are injected for deterministic testing.
export async function executeScenario(id,p,{idle,delay,alive=()=>true}){
 const step=fn=>{check(alive(),'Essai interrompu');fn();check(!p.failed,'Échec vocal');};
 const done=async()=>{await idle();check(alive(),'Essai interrompu');check(!p.failed&&!p.active,'Annonce non terminée');};
 const interrupt=async kind=>{await delay();check(alive(),'Essai interrompu');check(!p.failed&&p.active?.kind===kind,'Annonce déjà terminée ou indisponible : interruption non vérifiée. Relancer cet essai.');};
 p.start();
 switch(id){
 case 'pause':step(()=>p.roll(300));check(!p.active&&!p.pending.length,'Rappel prématuré');step(()=>p.pause(300));check(!p.active&&!p.pending.length&&p.activeSec===300,'Pause comptabilisée');step(()=>p.roll(300));await done();check(p.activeSec===600&&p.pauseSec===300&&!p.pending.length,'Horloge ou rappel incorrect');break;
 case 'cadroad':step(()=>check(p.cadence(advice),'Conseil refusé'));await interrupt('cadence');step(()=>p.roadEvent('right'));await done();step(()=>p.clearRoad());check(!p.active&&!p.advice,'Conseil répété');break;
 case 'waterroad':step(()=>p.roll(600));await interrupt('water');step(()=>p.roadEvent('right'));await done();check(p.pending.length===1&&!p.active,'Rappel perdu ou prématuré');step(()=>p.clearRoad());await done();check(!p.pending.length,'Rappel non acquitté');break;
 case 'waterdone':step(()=>p.roll(600));await done();step(()=>p.roadEvent('right'));await done();step(()=>p.clearRoad());check(!p.active&&!p.pending.length,'Rappel répété');break;
 case 'reroute':step(()=>p.roll(300));for(const type of ['off','return','join']){step(()=>p.roadEvent(type));await done();}step(()=>p.clearRoad());check(p.activeSec===300&&!p.pending.length,'Horloge réinitialisée');step(()=>p.roll(300));await done();check(!p.pending.length&&p.activeSec===600,'Rappel non acquitté');break;
 case 'loss':step(()=>check(p.cadence(advice),'Conseil refusé'));await interrupt('cadence');step(()=>p.loss());check(!p.active&&!p.advice,'Conseil persistant');break;
 default:throw Error('Scénario inconnu');
 }
}
export function renderGuide(parent,{beforeStart=()=>{}}={}){
 const q=id=>parent.querySelector(`[data-guide="${id}"]`),owner={};let epoch=0,p=null,running=false,log=[],selected=null;
 const status=t=>q('status').textContent=t;
 const showLog=()=>q('log').textContent=log.join('\n');
 const controls=()=>{for(const b of parent.querySelectorAll('button[data-scenario]'))b.disabled=running;q('stop').disabled=!running;};
 const stop=(message='Essai arrêté. Tu peux relancer le scénario voulu.')=>{epoch++;if(running){running=false;p?.stop();voiceEngine.stop(owner);status(message);controls();showLog();}};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function start(id){
  if(running)return;beforeStart();if(voiceEngine.busy()){status('Une autre annonce est en cours. Arrête les autres bancs vocaux puis réessaie.');return;}
  if(document.hidden)return;const s=scenarios.find(x=>x.id===id);if(!s)return;selected=s;log=[];showLog();q('expected').textContent=s.expected;
  running=true;const e=++epoch;controls();status('Essai en cours : '+s.name+' — écoute les annonces.');
  const alive=()=>running&&e===epoch&&!document.hidden;
  p=new PriorityPilot({transport:{speak(t,ok,fail){const r=voiceEngine.play(owner,t,success=>success?ok():fail());if(!r.ok)fail();},cancel(){voiceEngine.stop(owner);}},event:t=>{log.push(t);showLog();}});
  try{await executeScenario(id,p,{alive,delay:()=>wait(140),idle:async()=>{const end=Date.now()+22000;while(alive()&&p.active&&!p.failed&&Date.now()<end)await wait(30);}});if(!alive())return;running=false;p.stop();controls();status('Essai terminé. Contrôles du scénario réussis ; compare ce que tu as entendu au résultat attendu.');}
  catch(err){if(!alive())return;stop('Essai à refaire : '+err.message);}
 }
 for(const b of parent.querySelectorAll('button[data-scenario]'))b.onclick=()=>start(b.dataset.scenario);
 q('stop').onclick=()=>stop();
 addEventListener('pagehide',()=>stop('Page quittée : essai interrompu. Relance uniquement ce scénario.'));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('Page masquée : essai interrompu. Relance uniquement ce scénario.');});controls();return {stop};
}
export async function runGuideTests(){
 const results=[];
 async function test(name,fn){try{await fn();results.push(['C531 · '+name,true]);}catch(e){results.push(['C531 · '+name,false,e.message]);}}
 function fixture(){const events=[],spoken=[];let job=null;const p=new PriorityPilot({transport:{speak(t,ok,fail){spoken.push(t);job={ok,fail};},cancel(){job=null;}},event:t=>events.push(t)});return {p,events,spoken,idle:async()=>{const j=job;job=null;j?.ok();},delay:async()=>{},complete:()=>{const j=job;job=null;j?.ok();},fail:()=>job?.fail()};}
 const expected={pause:['Hydratation.'],cadroad:['Simulation. Rajoute une dent.','Simulation. Tournez à droite.'],waterroad:['Hydratation.','Simulation. Tournez à droite.','Hydratation.'],waterdone:['Hydratation.','Simulation. Tournez à droite.'],reroute:['Simulation. Hors parcours. Recalcul en cours.','Simulation. Itinéraire recalculé.','Simulation. Parcours retrouvé.','Hydratation.'],loss:['Simulation. Rajoute une dent.']};
 for(const s of scenarios)await test(s.name,async()=>{const f=fixture();await executeScenario(s.id,f.p,f);check(JSON.stringify(f.spoken)===JSON.stringify(expected[s.id]),'Ordre incorrect');check(!f.p.active&&!f.p.pending.length,'Annonce restante');if(['cadroad','waterroad','loss'].includes(s.id))check(f.events.some(t=>t.startsWith('Interrompue')),'Interruption absente');});
 await test('Interruption non démontrée si audio déjà terminé',async()=>{const f=fixture();let rejected=false;try{await executeScenario('waterroad',f.p,{...f,delay:async()=>f.complete()});}catch(e){rejected=e.message.includes('déjà terminée');}check(rejected,'Faux succès');});
 await test('Annulation du scénario avant direction',async()=>{const f=fixture();let alive=true,rejected=false;try{await executeScenario('cadroad',f.p,{...f,alive:()=>alive,delay:async()=>{alive=false;f.p.stop();}});}catch(e){rejected=true;}check(rejected&&f.spoken.length===1,'Direction après annulation');});
 await test('Échec vocal ne valide pas le scénario',async()=>{const f=fixture();let rejected=false;try{await executeScenario('pause',f.p,{...f,idle:async()=>f.fail()});}catch(e){rejected=true;}check(rejected&&f.p.pending.length===1,'Rappel perdu');});
 return results;
}
