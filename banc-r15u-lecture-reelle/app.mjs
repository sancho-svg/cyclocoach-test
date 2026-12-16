import {inspectLocalHistory,publicSummary} from './reader.mjs';
const $=id=>document.getElementById(id);
let running=false,epoch=0,diagnostic=null,ready=false;
const fmt=x=>x===null?'indisponible':Number.isFinite(x)?x.toFixed(1):'indisponible';
function refresh(){
 $('network').textContent=navigator.onLine?'Internet actif — couper avant la lecture':'Hors connexion';
 $('run').disabled=!ready||running||navigator.onLine||document.hidden;
 $('cancel').disabled=!running;
 $('export').disabled=running||!diagnostic;
}
function stop(reason){
 if(!running)return;
 epoch++;running=false;
 diagnostic={schema:'R15U-P1-diagnostic-v1',status:'interrupted',reason,localHistoryRead:false,privateValuesExported:false,activePrescription:false};
 $('phase').textContent='Lecture interrompue ; aucune conclusion conservée.';
 $('result').textContent='Aucun résultat valide.';
 refresh();
}
function render(r){
 const names={road:'Route',indoor:'Home-trainer',virtual:'Virtuel'};
 const lines=['Historique lu : '+r.activities+' activités.','Calendrier : '+r.confirmedDays+'/42 journées confirmées ; '+r.staleDays+' à réexaminer.','', 'CHARGE DES JOURNÉES ENREGISTRÉES — descriptive'];
 for(const [k,label] of [['recent','7 jours'],['medium','28 jours'],['long','42 jours']]){
  const w=r.recordedLoad.windows[k];
  lines.push(label+' : '+w.recordedDays+' jours avec vélo ; médiane de charge conditionnelle '+fmt(w.conditional.medianLower)+' à '+fmt(w.conditional.medianUpper)+' min équiv.');
 }
 lines.push('','DURÉES FIT — temps déclaré, pas tolérance démontrée');
 for(const w of r.duration.windows){
  lines.push(w.days+' jours :');
  for(const [k,v] of Object.entries(w.byKind))lines.push('  '+names[k]+' : '+v.sessions+' séance(s), médiane '+fmt(v.medianDeclaredMinutes)+' min');
 }
 lines.push('','Registre de confirmations : '+(r.confirmationStorePresent?'présent':'absent'),'Journal de ressenti : '+(r.wellbeing.storePresent?'présent':'absent'),'Disponibilités : '+(r.availability.storePresent?'présentes':'absentes'),'Une journée non confirmée n’est pas assimilée à du repos.','Aucune prescription active.');
 $('result').textContent=lines.join('\n');
}
$('run').onclick=async()=>{
 if(!ready||running||navigator.onLine||document.hidden)return;
 const token=++epoch;running=true;diagnostic=null;$('exportState').textContent='';$('result').textContent='Lecture en cours…';$('phase').textContent='Vérification de l’historique local…';refresh();
 const active=()=>running&&token===epoch&&!navigator.onLine&&!document.hidden;
 try{
  const r=await inspectLocalHistory({explicit:true,active,progress:(i,n)=>{if(active()&&Number.isFinite(i)&&Number.isFinite(n))$('phase').textContent='FIT vérifiés : '+i+' / '+n}});
  if(!active())return;
  render(r);
  diagnostic={schema:'R15U-P1-diagnostic-v1',status:'success',...publicSummary(r),diagnosticSchema:'R15U-P1-diagnostic-v1',networkAtEnd:false};
  $('phase').textContent='Lecture locale terminée. Aucun enregistrement modifié.';
 }catch(e){
  if(!active())return;
  $('result').textContent='Lecture non aboutie : '+String(e.message).slice(0,200);
  diagnostic={schema:'R15U-P1-diagnostic-v1',status:'refused',reason:'local-read-not-qualified',localHistoryRead:false,privateValuesExported:false,activePrescription:false,networkAtEnd:false};
  $('phase').textContent='Historique non qualifié ; aucun résultat sportif utilisé.';
 }finally{if(token===epoch){running=false;refresh()}}
};
$('cancel').onclick=()=>stop('user-stop');
$('export').onclick=()=>{
 if(!diagnostic||running)return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(diagnostic,null,2)],{type:'application/json'})),a=document.createElement('a');
 a.href=url;a.download='diagnostic-R15U-lecture-reelle.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 $('exportState').textContent='Téléchargement demandé ; vérifier la présence du fichier.';
};
window.addEventListener('online',()=>{stop('network-returned');refresh()});
window.addEventListener('offline',refresh);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('page-hidden');refresh()});
ready=true;$('module').textContent='Composants chargés — R15U-P1 prêt.';refresh();
