import {inspectLocalCandidates,publicSummary} from '../banc-r16g-preuves-fit/reader.mjs';
const $=id=>document.getElementById(id),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let ready=false,busy=false,epoch=0,inventory=null,diagnostic=null;
const offline=()=>!navigator.onLine&&!document.hidden;
const kinds={road:'Route',indoor:'Home-trainer',virtual:'Virtuel'};
function refresh(){
 $('network').textContent=navigator.onLine?'Internet actif — couper avant lecture':'Hors connexion';
 $('read').disabled=!ready||busy||!offline();
 $('cancel').disabled=!busy;
 $('activity').disabled=busy||!offline()||!inventory;
 $('verify').disabled=busy||!offline()||!inventory||!$('activity').value;
 $('export').disabled=busy||!diagnostic;
}
function resetInventory(){inventory=null;$('activity').replaceChildren(new Option('Choisir une activité',''));$('inventory').textContent='Inventaire non lu.'}
function report(status,r=null){diagnostic={...(r?publicSummary(r):{}),schema:'R16H-P1-diagnostic-v1',status,localHistoryRead:r?.localHistoryRead===true,protocolVerified:false,assessmentEligible:false,activePrescription:false,privateValuesExported:false,networkAtEnd:navigator.onLine}}
function stop(){if(!busy)return;epoch++;busy=false;resetInventory();$('result').textContent='Aucun résultat conservé.';$('phase').textContent='Lecture interrompue.';report('interrupted');refresh()}
async function run(select){
 if(busy||!offline()||select&&(!inventory||!$('activity').value))return;
 const before=inventory,id=select?$('activity').value:null,token=++epoch;
 busy=true;diagnostic=null;if(!select)resetInventory();$('result').textContent='Aucun résultat conservé.';$('phase').textContent='Lecture et vérification des FIT…';refresh();
 const active=()=>busy&&token===epoch&&offline();
 try{
  const r=await inspectLocalCandidates({explicit:true,ids:id?[id]:[],active,progress:(i,n)=>{if(active()&&Number.isFinite(i)&&Number.isFinite(n))$('phase').textContent='Fichiers vérifiés : '+i+' / '+n}});
  if(!active())return;
  if(select){
   if(!same(r.catalogSource,before.catalogSource)||!same(r.inventory,before.inventory)||r.candidates.length!==1||r.candidates[0].id!==id)throw Error('Inventaire changé : relire avant sélection');
   const c=r.candidates[0],yes=x=>x?'Oui':'Non';
   $('result').textContent=['Intégrité du FIT : vérifiée','Chronologie stricte du compteur : '+yes(c.strictTimer),'Horodatages uniques et ordonnés : '+yes(c.orderedUniqueTimestamps),'Fenêtre de chronométrage continue de 20 min : '+yes(c.continuous20minWindowPresent),'Relevés cardiaques présents : '+yes(c.counts.heart>0),'Relevés de cadence présents : '+yes(c.counts.cadence>0),'Champs de puissance présents : '+yes(c.counts.power>0),'Protocole FTP : non vérifié','Aucune FTP calculée.'].join('\n');
   report('candidate-verified',r);$('phase').textContent='Qualification technique terminée. Aucun fichier modifié.';
  }else{
   inventory=r;const options=r.inventory.slice(0,20);
   options.forEach((x,i)=>$('activity').append(new Option((i+1)+' — '+x.date+' — '+(kinds[x.kind]??'Autre'),x.id)));
   $('inventory').textContent=r.inventory.length+' activité(s) unique(s). Jusqu’à 20 activités récentes proposées.';
   report('inventory-verified',r);$('phase').textContent='Inventaire terminé. Choisis une activité à vérifier.';
  }
 }catch(e){if(token!==epoch)return;resetInventory();report('read-refused');$('phase').textContent='Lecture non aboutie : '+String(e.message).slice(0,150)}
 finally{if(token===epoch){busy=false;refresh()}}
}
$('read').onclick=()=>run(false);$('verify').onclick=()=>run(true);$('cancel').onclick=stop;$('activity').onchange=()=>{diagnostic=null;$('result').textContent='Activité sélectionnée, vérification à effectuer.';$('phase').textContent='Vérifie le FIT sélectionné avant d’exporter.';refresh()};
$('export').onclick=()=>{if(!diagnostic||busy)return;const u=URL.createObjectURL(new Blob([JSON.stringify(diagnostic,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='diagnostic-R16H-preuves-fit.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
window.addEventListener('online',()=>{stop();refresh()});window.addEventListener('offline',refresh);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();refresh()});
ready=true;$('module').textContent='R16H-P1 prêt.';refresh();
