import {createReader} from './client.mjs';
import {nextStep} from '../banc-r18o-fantome-test-guide/flow.mjs';
import {localDay} from '../banc-r10h-local-calendar/local.mjs';
const $=id=>document.getElementById(id);
const phases={demarrage:'Démarrage du lecteur local',ouverture:'Ouverture des archives locales',catalogue:'Reconstruction du catalogue',archives:'Préparation des originaux historiques',originaux:'Audit des originaux',paires:'Comparaison des FIT déjà associés',relecture:'Relecture de contrôle','archives-finales':'Vérification finale des archives','originaux-finaux':'Vérification finale des FIT ajoutés'};
let cacheReady=false,cacheBusy=false,supported=true,busy=false,epoch=0,report=null,day=localDay(Date.now());
const offline=()=>cacheReady&&!navigator.onLine&&!document.hidden&&localDay(Date.now())===day;
const session=createReader({onPhase:(stage,i,n)=>{if(busy&&offline())$('status').textContent=(phases[stage]??'Lecture locale')+(Number.isInteger(i)&&Number.isInteger(n)?' : '+i+' / '+n:'…')},onTick:seconds=>{$('elapsed').textContent='Temps de lecture : '+seconds+' s. Tu peux interrompre sans modifier tes archives.'}});
export function setCacheState(state){cacheReady=state.ready===true;cacheBusy=state.busy===true;supported=state.supported===true;if(!cacheReady){if(busy||report)stop();else $('status').textContent=cacheBusy?'Préparation du cache public.':'Aucune lecture commencée.'}else if(!busy&&!report)$('status').textContent='Cache vérifié.';refresh()}
function refresh(){
 const step=nextStep({supported,cacheReady,cacheBusy,online:navigator.onLine,visible:!document.hidden,busy,report,candidates:0});
 $('network').textContent=step.action==='read'?'Appuie sur Auditer les archives historiques.':step.text;
 for(const id of ['prepareOffline','read','cancel','export'])$(id).disabled=step.action!==id;
}
function stop(){const wasReading=busy||report!==null;session.clear();epoch++;busy=false;report=null;$('result').textContent='Aucun résultat conservé.';$('elapsed').textContent='';$('status').textContent=wasReading?'Lecture interrompue.':'Aucune lecture commencée.';refresh()}
$('read').onclick=async()=>{
 if(busy||!offline()||$('read').disabled)return;
 const token=++epoch;busy=true;report=null;$('elapsed').textContent='Temps de lecture : 0 s';$('result').textContent='';$('status').textContent='Vérification des archives…';refresh();
 const active=()=>token===epoch&&offline();
 try{
  const r=await session.run();if(!active())return;
  if(r.schema!=='R18P-source-audit-v1'||r.status!=='read-success'||r.privateValuesExported!==false||r.referenceApproved!==false)throw Error('read-refused');
  report=r;const p=r.primaryRoad,a=r.alternateRoad;
  $('result').textContent=['Activités uniques : '+r.activities,'Sorties route : '+r.roadActivities,'Originaux vérifiés : '+r.originals,'FIT alternatifs route : '+a.total,'Bornes GPS à 1 s maximum : '+p.bothWithin1s,'Lacunes GPS longues : '+p.longGap,'Portions sans lacune GPS : '+p.gaplessSection,'Portions sans lacune : alternatif seul : '+r.pairs.section.alternateOnly,'Aucun parcours entier approuvé.'].join('\n');
  $('status').textContent='Audit terminé. Originaux préservés.';
 }catch(e){if(active()){
  $('status').textContent=e.message==='timeout'?'Lecture arrêtée : délai maximal dépassé.':e.message.startsWith('worker-')?'Le lecteur local n’a pas démarré ou a été interrompu.':'Lecture refusée : archives non vérifiées.';
  $('result').textContent='Aucun résultat conservé.';
  report={schema:'R18P-source-audit-v1',status:e.message==='timeout'?'timeout':'read-refused',localHistoryRead:false,activePrescription:false,privateValuesExported:false};
 }}finally{if(token===epoch){session.clear();busy=false;refresh();$('elapsed').textContent=''}}
};
$('cancel').onclick=stop;
$('export').onclick=()=>{if(!report||busy||!offline()||$('export').disabled)return;const u=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R18P-sources.json';a.click();$('status').textContent='Export déclenché. Vérifie le téléchargement.';setTimeout(()=>URL.revokeObjectURL(u),1000)};
window.addEventListener('online',stop);window.addEventListener('offline',refresh);window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else refresh()});setInterval(()=>{const d=localDay(Date.now());if(d!==day){day=d;stop()}},1000);$('status').textContent='R18P-P1 prêt.';refresh();
