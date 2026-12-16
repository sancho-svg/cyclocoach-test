import {inspectLocalInventory,publicSummary} from './inventory.mjs';
const $=id=>document.getElementById(id);
let ready=true,busy=false,epoch=0,report=null;
const offline=()=>!navigator.onLine&&!document.hidden;
function refresh(){$('network').textContent=offline()?'Hors connexion — lecture autorisée':'Couper Internet et garder cet écran ouvert.';$('read').disabled=!ready||busy||!offline();$('cancel').disabled=!busy;$('export').disabled=busy||!report||!offline()}
function stop(){epoch++;busy=false;report=null;$('result').textContent='Aucun résultat conservé.';$('status').textContent='Lecture interrompue.';refresh()}
$('read').onclick=async()=>{
 if(busy||!offline())return;
 const token=++epoch;busy=true;report=null;$('result').textContent='';$('status').textContent='Vérification des archives…';refresh();
 const active=()=>busy&&token===epoch&&offline();
 try{
  const r=await inspectLocalInventory({explicit:true,active,progress:(i,n)=>{if(active())$('status').textContent='Originaux inventoriés : '+i+' / '+n}});
  if(!active())return;
  report={...publicSummary(r),networkAtEnd:false};
  const p=report.pauseTiers,m=report.minuteInventory;
  $('result').textContent=['Activités uniques : '+report.activities,'Sorties route : '+report.roadActivities,'Durées FIT fractionnaires : '+report.fractionalDeclared,'Bornes GPS compatibles, non exactes : '+report.boundedEndpoints,'Chronologie GPS observée exploitable : '+report.eligibleObservedReplay,'Priorité 1 — aucune pause détectée, horloge stricte : '+p[1],'Priorité 2 — aucune pause détectée, horloge partiellement vérifiée : '+p[2],'Priorité 3 — pauses courtes quantifiées : '+p[3],'Exclus pour pauses : '+p.excluded,'Exclus pour chronologie GPS : '+(report.roadActivities-report.eligibleObservedReplay),'Activités avec coordonnées manquantes : '+report.gpsFindings.missingCoordinate,'Activités avec GPS manquant au départ : '+report.gpsFindings.leadingMissing,'Activités avec GPS manquant en cours de route : '+report.gpsFindings.interiorMissing,'Activités avec lacunes GPS longues : '+report.gpsFindings.longGpsGap,'Activités avec horodatages absents ou non croissants : '+report.gpsFindings.missingTime+' / '+report.gpsFindings.nonIncreasingTime,'--- Seuil de 60 secondes (événements du chronomètre) ---','Sans arrêt chronométré long observé : '+m['no-long-timer-stop-observed'].activities,'Avec arrêt chronométré long : '+m['long-timer-stop-observed'].activities,'Seuil incertain : '+m['threshold-uncertain'].activities,'Événements non qualifiés : '+m.unknown.activities,'Sans arrêt long observé ni lacune GPS longue : '+m['no-long-timer-stop-observed'].noLongGpsGap,'Arrêts ordinaires individuels : '+report.stopCounts['ordinary-stop'],'Pauses longues présumées : '+report.stopCounts['presumed-pause'],'Ce bilan ne prouve pas la cause des arrêts ni l’absence physique de pause.','--- Analyse indépendante des pauses ---','Sans pause observée : '+report.pauseEvidenceCounts['no-pause-observed'],'Sans pause, preuve provisoire : '+report.pauseEvidenceCounts['no-pause-provisional'],'Pause détectée ou déclarée : '+report.pauseEvidenceCounts['pause-evidence'],'Situation indéterminée : '+report.pauseEvidenceCounts.unknown,'Sans pause observée et sans longue lacune GPS : '+report.joint['no-pause-observed'].noLongGpsGap,'Sans pause provisoire et sans longue lacune GPS : '+report.joint['no-pause-provisional'].noLongGpsGap,'Activités avec lacunes associées à des arrêts chronométrés compatibles : '+report.gapEvidence.activitiesWithCompatibleTimerStops,'Activités avec lacunes inexpliquées : '+report.gapEvidence.activitiesWithUnexplainedGaps,'Empreintes des originaux revérifiées.'].join('\n');
  $('status').textContent='Inventaire terminé. Aucun fichier modifié.';
 }catch(e){if(token!==epoch)return;$('status').textContent='Lecture refusée : '+String(e.message).slice(0,120);report={schema:'R17U-technical-inventory-v1',status:'read-refused',localHistoryRead:false,activePrescription:false,privateValuesExported:false}}
 finally{if(token===epoch){busy=false;refresh()}}
};
$('cancel').onclick=stop;
$('export').onclick=()=>{if(!report||busy||!offline())return;const u=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R17U-fantome.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
window.addEventListener('online',stop);window.addEventListener('offline',refresh);document.addEventListener('visibilitychange',()=>{if(document.hidden&&busy)stop();else refresh()});
$('status').textContent='R17U-P1 prêt.';refresh();
