import {GradeDisplay} from './grade-display.mjs';
import {fix,cadence,simulated} from './fixtures.mjs';
const $=id=>document.getElementById(id);
let engine,interval=null,d=80,ready=false;
const start=$('start'),cache=$('cache');
function paint(r){$('grade').textContent=r.gradeText;$('gradeNote').textContent=r.gradeNote;$('target').textContent=r.targetText;$('targetNote').textContent=r.targetNote;document.body.dataset.source=r.source;document.body.dataset.demoTarget=r.demoTarget?'yes':'no';}
function phase(){return d<150?'Plat':d<240?'Transition vers la montée':d<300?'Montée':d<435?'Transition vers la descente':d<500?'Descente':d<620?'Transition vers une pente faible':'Pente faible';}
function step(){
 if(d>675){
  clearInterval(interval);interval=null;paint(engine.read((d*200)+5000));$('phase').textContent='Simulation terminée';$('detail').textContent='Fin du signal : aucune ancienne pente ni cible conservée.';$('progress').value=120;start.textContent='Relancer la simulation';start.disabled=!ready;return;
 }
 // Deliberate simulated interruption to exercise loss and reacquisition.
 const missing=d===515||d===520||d===525,now=d*200;
 const f=fix(d,now,missing?{moving:false}:{});
 paint(engine.observe({nowMs:now,fix:f,cadence}));$('phase').textContent=missing?'Signal GPS simulé indisponible':phase();$('detail').textContent='Positions et relief fictifs · aucune consigne sportive réelle.';$('progress').value=(d-80)/5+1;document.body.dataset.frame=String(d);d+=5;
}
start.addEventListener('click',()=>{if(!ready||interval!==null)return;start.disabled=true;engine=new GradeDisplay(simulated());d=80;step();interval=setInterval(step,55);});
async function prepare(){
 if(!('serviceWorker' in navigator)){cache.textContent='Préparation hors connexion indisponible dans ce navigateur.';return;}
 try{
  const expected=new URL('./sw.js',location.href).href;
  if(navigator.serviceWorker.controller?.scriptURL!==expected)await navigator.serviceWorker.register('./sw.js');
  await navigator.serviceWorker.ready;
  if(!navigator.serviceWorker.controller)await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('worker-not-controlling')),10000);navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);resolve();},{once:true});});
  // Query the controlling worker, verifying every cached resource again before allowing the simulation.
  if(navigator.serviceWorker.controller?.scriptURL!==expected)throw Error('wrong-worker');
  const result=await new Promise((resolve,reject)=>{const channel=new MessageChannel(),timer=setTimeout(()=>reject(Error('cache-not-confirmed')),12000);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};navigator.serviceWorker.controller.postMessage({type:'verify-r20c'},[channel.port2]);});
  if(!result?.ok)throw Error('cache verification failed');
  cache.textContent=result.count+' / '+result.total+' ressources vérifiées · hors connexion prêt';ready=true;start.disabled=false;
 }catch{cache.textContent='Préparation locale non vérifiée. Rechargez cette page en ligne.';}
}
void prepare();
