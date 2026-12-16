import {nextStep} from '../banc-r18o-fantome-test-guide/flow.mjs';
import {runScenario} from './scenario.mjs';
const $=id=>document.getElementById(id);
let cacheReady=false,cacheBusy=false,supported=true,busy=false,report=null,timer=null,epoch=0;
const offline=()=>cacheReady&&!navigator.onLine&&!document.hidden;
function refresh(){
 document.body.dataset.busy=String(busy);
 const step=nextStep({supported,cacheReady,cacheBusy,online:navigator.onLine,visible:!document.hidden,busy,report,candidates:0});
 $('network').textContent=step.action==='read'?'Appuie sur Lancer la simulation fantôme.':busy?'Observe les exemples. Interromps uniquement si nécessaire.':step.text;
 for(const id of ['prepareOffline','read','cancel','export'])$(id).disabled=step.action!==id;
}
function stop(){const prior=busy||report!==null;clearTimeout(timer);timer=null;epoch++;busy=false;report=null;$('scene').hidden=true;$('result').textContent='Aucun résultat conservé.';$('status').textContent=prior?'Simulation interrompue.':'Aucune simulation effectuée.';refresh()}
export function setCacheState(state){cacheReady=state.ready===true;cacheBusy=state.busy===true;supported=state.supported===true;if(!cacheReady){if(busy||report)stop();else $('status').textContent=cacheBusy?'Préparation du cache public.':'Aucune simulation effectuée.'}else if(!busy&&!report)$('status').textContent='Cache vérifié.';refresh()}
function seconds(ms){const s=Math.ceil(ms/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function draw(f){
 const q=f.r,d=$('delta');$('scene').hidden=false;$('phase').textContent=f.label;d.dataset.kind='hidden';$('note').textContent='';
 const prog=f.kind==='progress';$('map').hidden=!prog;$('legend').hidden=!prog;
 if(prog){
  const v=q.display;$('realMarker').setAttribute('transform','translate(0 '+(140-Math.min(120,f.y*2))+')');
  $('ghostMarker').style.display=v?.ghostPosition?'':'none';$('ghostLegend').hidden=!v?.ghostPosition;
  if(v?.ghostPosition)$('ghostMarker').setAttribute('transform','translate(0 '+(140-Math.min(120,v.ghostPosition.alongM*2))+') translate('+(Math.abs(v.ghostPosition.alongM-f.y)<8?25:0)+' 0)');
  if(!v){d.textContent='Écart masqué';$('note').textContent='Comparaison en attente ou non qualifiée.'}
  else {const x=Math.round(v.advanceS);d.dataset.kind=x>0?'advance':x<0?'delay':'equal';d.textContent=x===0?'À égalité':x>0?'Avance : '+x+' s':'Retard : '+Math.abs(x)+' s';$('note').textContent=v.provisional?'Alignement provisoire — aucun résultat officiel.':'Temps au même point du parcours fictif.'}
 }else{
  if(q.remainingMs!==null){d.dataset.kind='clock';d.textContent=seconds(q.remainingMs)}
  else d.textContent='Pause en attente';
  $('note').textContent=q.state==='wait-safe-resume'?'Reprise lorsque les conditions le permettent.':q.state==='completed'?'Nouvel alignement nécessaire.':q.state==='countdown'?'Temps fictif accéléré.':'Aucun compte à rebours avant immobilisation confirmée.';
 }
}
$('read').onclick=()=>{
 if(busy||!offline()||$('read').disabled)return;
 let r;try{r=runScenario()}catch{ $('status').textContent='Simulation refusée.';report={schema:'R18S-ghost-guided-simulation-v1',status:'simulation-refused',simulationOnly:true,activePrescription:false,privateValuesExported:false};refresh();return }
 busy=true;report=null;const token=++epoch;let i=0;$('result').textContent='';refresh();
 function next(){
  if(token!==epoch||!offline())return;
  if(i>=r.frames.length){busy=false;report=r.report;$('scene').hidden=true;$('status').textContent='Simulation terminée.';$('result').textContent=report.passed+' / '+report.total+' contrôles de la simulation. Le parcours et les événements étaient fictifs.';refresh();return}
  const f=r.frames[i++];$('status').textContent='Simulation '+i+' / '+r.frames.length;draw(f);timer=setTimeout(next,f.duration);
 }
 next();
};
$('cancel').onclick=stop;
$('export').onclick=()=>{if(!report||busy||!offline()||$('export').disabled)return;const u=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R18S-fantome.json';a.click();$('status').textContent='Export déclenché. Vérifie le téléchargement.';setTimeout(()=>URL.revokeObjectURL(u),1000)};
window.addEventListener('online',stop);window.addEventListener('offline',refresh);window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else refresh()});refresh();
