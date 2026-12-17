import {createRecorder,inspectTrace} from './recorder.mjs';

import {openStore,checkpoint,latest,forget} from './store.mjs';
const $=id=>document.getElementById(id),keys=['prepareOffline','gps','start','stop','fit','export','erase'];
let stage='boot',cache={ready:false,busy:false,supported:false},r=createRecorder(),db=null,id=null,trace=null,report=null,watch=null,wake=null,timer=null,pending=Promise.resolve(),writing=false,failed=false,readyToStart=false,checking=false,lastSave=0,storageConfirmed=false;
const status=s=>{$('status').textContent=s};
function render(){
 let active=null;
 if(stage==='boot'&&db&&!cache.busy&&cache.supported)active='prepareOffline';
 if(stage==='offline'&&db&&cache.ready&&!navigator.onLine)active='gps';
 if(stage==='acquire'&&cache.ready&&readyToStart&&wake&&!wake.released&&!navigator.onLine)active='start';
 if(stage==='recording')active='stop';
 if(stage==='saved')active='fit';
 if(stage==='partial'||stage==='compared')active='export';
 if(stage==='exported')active='erase';
 for(const key of keys)$(key).disabled=key!==active;
 $('file').disabled=stage!=='saved';
 $('counts').textContent=(trace?.points.length??r.count())+' position(s) enregistrée(s)';
}
export function setCacheState(state){cache=state;if(stage==='boot'&&cache.ready){stage='offline';status('Couper Internet (Wi-Fi et données mobiles), laisser la localisation activée.')}render()}
function clear(){if(watch!==null){navigator.geolocation.clearWatch(watch);watch=null}if(timer!==null){clearInterval(timer);timer=null}if(wake){wake.release().catch(()=>{});wake=null}}
function fail(reason){failed=true;r.flag(reason)}
function retryGps(message){if(stage!=='acquire')return;stage='offline';readyToStart=false;clear();status(message);render()}
function save(){
 if(writing||!id||r.phase()!=='recording')return;
 writing=true;lastSave=performance.now();const snap=r.snapshot();
 pending=checkpoint(db,id,snap).catch(()=>{fail('storage');status('Sauvegarde interrompue. À l’arrêt seulement, terminer pour conserver ce qui est possible.')}).finally(()=>{writing=false});
}
async function getWake(){
 if(!navigator.wakeLock)return false;
 try{const lock=await navigator.wakeLock.request('screen');wake=lock;lock.addEventListener('release',()=>{if(wake===lock){wake=null;if(stage==='recording'||stage==='starting'){fail('wake-lock');save()}else if(stage==='acquire')retryGps('Maintien de l’écran interrompu. À l’arrêt, préparer de nouveau le GPS.');render()}});return true}catch{return false}
}
$('gps').onclick=async()=>{
 if($('gps').disabled)return;stage='acquire';render();status('Recherche de positions GPS précises à l’arrêt…');
 try{
  db??=await openStore();storageConfirmed=false;trace=null;report=null;
  if(!navigator.geolocation||!await getWake())throw Error('gps-or-wake-unavailable');
  r=createRecorder();r.prepare();failed=false;
  watch=navigator.geolocation.watchPosition(pos=>{
   if(stage!=='acquire'&&stage!=='recording')return;
   r.observe(pos,Date.now(),performance.now());
   if(stage==='acquire'){readyToStart=r.stationary(Date.now());if(readyToStart)status('Téléphone immobile. Démarrer ici, puis lancer le Dura en restant à l’arrêt.');else status('Attendre le GPS à l’arrêt…')}
   if(stage==='recording'&&performance.now()-lastSave>=30000)save();
   render();
  },error=>{if(stage==='recording'||stage==='starting'){fail('gps-error');save()}else if(stage==='acquire'){if(error?.code===1)retryGps('Autorisation GPS refusée. Vérifier les autorisations Android puis réessayer à l’arrêt.');else retryGps('GPS indisponible. Vérifier la localisation Android, puis réessayer à l’arrêt.')}},{enableHighAccuracy:true,maximumAge:0,timeout:10000});
  timer=setInterval(()=>{if(stage==='acquire'){readyToStart=r.stationary(Date.now());if(!readyToStart)status('Attendre des positions GPS récentes à l’arrêt…');render()}},1000);
 }catch{clear();stage='offline';status('Préparation GPS impossible. Vérifier les autorisations et réessayer hors connexion.');render()}
};
$('start').onclick=async()=>{
 if($('start').disabled)return;if(!r.start(Date.now(),true)){readyToStart=false;status('Positions GPS trop anciennes. Attendre à l’arrêt…');render();return}
 stage='starting';render();id=crypto.randomUUID();lastSave=performance.now();
 try{await checkpoint(db,id,r.snapshot());if(document.hidden)fail('hidden');if(navigator.onLine)fail('network');if(!wake||wake.released)fail('wake-lock');stage='recording';status('Enregistrement actif. Attendre quelques secondes à l’arrêt avant de lancer le Dura. Rouler normalement, sans toucher cet écran. À l’arrivée, arrêter le Dura, attendre quelques secondes à l’arrêt, puis terminer ici.');render()}
 catch{r.flag('storage');r.stop(Date.now(),true);clear();stage='offline';status('Enregistrement non démarré : sauvegarde locale impossible.');render()}
};
$('stop').onclick=async()=>{
 if($('stop').disabled)return;if(failed)r.flag('interrupted');r.stop(Date.now(),true);stage='saving';render();clear();status('Sauvegarde locale de la trace…');await pending;trace=r.snapshot();if(failed&&!trace.issues.includes('interrupted'))trace.issues.push('interrupted');
 try{await checkpoint(db,id,trace);const saved=await latest(db);if(saved.id!==id||JSON.stringify(saved.trace)!==JSON.stringify(trace))throw Error('readback');storageConfirmed=true;stage=inspectTrace(trace).continuous?'saved':'partial';status(stage==='saved'?'Trace conservée. Choisir le FIT exact de cette sortie dès qu’il est disponible.':'Trace partielle conservée. Aucune référence complète reconnue.');}
 catch{stage='partial';failed=true;status('Sauvegarde finale non confirmée. Le diagnostic indiquera cet échec.')}
 render();
};
function compareWorker(trace,raw){return new Promise((ok,no)=>{
 const w=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});let settled=false;
 const finish=(err,value)=>{if(settled)return;settled=true;clearTimeout(timer);w.terminate();err?no(err):ok(value)};
 const timer=setTimeout(()=>finish(Error('comparison-timeout')),60000);
 w.onmessage=e=>{const x=e.data;if(x?.schema!=='R18X-corroboration-v1'||x.referenceApproved!==false||x.privateValuesExported!==false)finish(Error('invalid-worker-result'));else finish(null,x)};
 w.onerror=()=>finish(Error('worker-error'));w.onmessageerror=()=>finish(Error('worker-message-error'));
 try{w.postMessage({trace,raw},[raw])}catch(e){finish(e)}
})}
$('fit').onclick=()=>{if(!$('fit').disabled)$('file').click()};
$('file').onchange=async()=>{
 if(stage!=='saved'||checking)return;const f=$('file').files[0];if(!f)return;checking=true;stage='checking';render();status('Comparaison locale des deux sources…');
 try{if(f.size>16*1024*1024)throw Error('too-large');report=await compareWorker(trace,await f.arrayBuffer());stage='compared';$('result').textContent=report.status==='candidate-for-manual-review'?'Concordance observée : '+report.matched+' / '+report.compared+' positions comparées. Référence non homologuée.':'Comparaison non concluante. Référence non homologuée.';status('Exporter uniquement le diagnostic anonyme.')}
 catch{stage='saved';status('Lecture FIT impossible. Choisir le FIT exact de cette sortie.')}
 finally{checking=false;$('file').value='';render()}
};
$('export').onclick=()=>{
 if($('export').disabled)return;const q=inspectTrace(trace),diagnostic={schema:'R18X-diagnostic-v1',privateValuesExported:false,referenceApproved:false,storageConfirmed,trace:q,comparison:report,interrupted:trace?.phase!=='finished'};
 const url=URL.createObjectURL(new Blob([JSON.stringify(diagnostic,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='diagnostic-R18X-reference.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);stage='exported';status('Diagnostic exporté. La trace reste ici ; tu peux la supprimer si tu le souhaites.');render()
};
$('erase').onclick=async()=>{if($('erase').disabled)return;stage='erasing';render();try{await forget(db,id);stage='done';trace=null;status('Enregistrement local supprimé. Aucune archive cycliste modifiée.')}catch{stage='exported';status('Suppression non confirmée. Réessayer.')}render()};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(stage==='recording'||stage==='starting')){fail('hidden');save()}else if(!document.hidden&&stage==='acquire'&&!wake)getWake().then(render);render()});
window.addEventListener('pagehide',()=>{if(stage==='recording'){fail('interrupted');save()}});
window.addEventListener('online',()=>{if(stage==='recording'||stage==='starting'){fail('network');save()}else if(stage==='offline')status('Couper Internet (Wi-Fi et données mobiles) pour continuer.');render()});
window.addEventListener('offline',()=>{if(stage==='offline')status('Hors connexion : autoriser le GPS local à l’arrêt.');render()});
(async()=>{try{db=await openStore();const prior=await latest(db);if(prior.trace){id=prior.id;trace=prior.trace;storageConfirmed=trace.phase==='finished';stage=inspectTrace(trace).continuous?'saved':'partial';status(stage==='saved'?'Trace locale retrouvée. Choisir le FIT exact de cette sortie.':'Trace interrompue retrouvée. Exporter le diagnostic anonyme.');render()}}catch{status('Stockage local non disponible. Recharger la page pour réessayer.')}finally{render()}})();
render();
